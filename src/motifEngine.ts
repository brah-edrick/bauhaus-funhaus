import { nanoid } from 'nanoid';
import type { ShapeKind, TileSpec } from './bauhausShapes';
import { MOTIFS, type MotifDefinition, type MotifTile } from './motifs';
import type { PaletteId } from './palettes';

export const MIN_ACTIVE_MOTIFS = 1;
export const MAX_ACTIVE_MOTIFS = 3;
/** Target tile budget per concurrent motif when scaling with viewport/density */
export const TILES_PER_MOTIF = 40;
export const MAX_MOTIF_CAP = 14;
/** Cooldown duration in ms per tile of motif area (rows × cols) */
export const COOLDOWN_MS_PER_TILE = 12_000;

export interface MotifLimits {
  min: number;
  max: number;
}

/**
 * Computes the minimum and maximum number of motifs to render simultaneously,
 * scaled proportionally to the total number of tiles in the grid.
 */
export function getMotifLimits(rows: number, cols: number): MotifLimits {
  const totalTiles = Math.max(1, rows * cols);
  const proportionalMax = Math.round(totalTiles / TILES_PER_MOTIF);
  const max = Math.max(
    totalTiles >= 45 ? 2 : 1,
    Math.min(MAX_MOTIF_CAP, proportionalMax),
  );
  const min = Math.max(1, Math.min(max, Math.round(max * 0.4)));
  return { min, max };
}

export function getMotifCooldownMs(rows: number, cols: number): number {
  return rows * cols * COOLDOWN_MS_PER_TILE;
}

export function recordMotifCooldown(
  cooldowns: Map<string, number>,
  motif: Pick<ActiveMotif, 'motifId' | 'rows' | 'cols'>,
  now = Date.now(),
): void {
  cooldowns.set(motif.motifId, now + getMotifCooldownMs(motif.rows, motif.cols));
}

export type MotifPhase = 'revealing' | 'holding' | 'dissolving';

export interface ActiveMotif {
  id: string;
  motifId: string;
  exclusivePalette?: PaletteId;
  top: number;
  left: number;
  rows: number;
  cols: number;
  specs: TileSpec[][];
  /** Remaining coordinates to flip into place during 'revealing' */
  pendingReveal: Array<{ r: number; c: number }>;
  /** Remaining coordinates to release back to ambient during 'dissolving' */
  pendingDissolve: Array<{ r: number; c: number }>;
  /** Map of "r-c" -> true for tiles currently owned/displayed by this motif */
  ownedKeys: Set<string>;
  phase: MotifPhase;
  holdUntil: number;
  createdAt: number;
}

export const coordKey = (r: number, c: number) => `${r}-${c}`;

const getRandomAxis = (): 'rotateX' | 'rotateY' =>
  Math.random() < 0.5 ? 'rotateY' : 'rotateX';

const shuffleArray = <T,>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Optionally extends tileable motifs (like Sine Ribbon or Petal Frieze)
 * horizontally when the grid is wide enough.
 */
function buildMotifTiles(
  motif: MotifDefinition,
  maxCols: number,
): MotifTile[][] {
  if (!motif.tileable) return motif.tiles;

  // Repeating unit column widths for tileable motifs
  const unitCols =
    motif.id === 'sine-ribbon' || motif.id === 'teardrop-wave' ? 2 : 3;
  const possibleMultiples = [2, 3, 4].filter(
    (m) => m * unitCols <= maxCols && m * unitCols >= 4,
  );
  if (possibleMultiples.length === 0) return motif.tiles;

  const targetCols =
    possibleMultiples[Math.floor(Math.random() * possibleMultiples.length)] *
    unitCols;

  return motif.tiles.map((row) =>
    Array.from({ length: targetCols }, (_, c) => {
      const base = row[c % row.length];
      // Alternate color slot gently across tiled repetitions for Sine Ribbon
      const colorSlot =
        motif.id === 'sine-ribbon'
          ? (base.colorSlot + Math.floor(c / unitCols)) % 2
          : base.colorSlot;
      return { ...base, colorSlot };
    }),
  );
}

function resolveMotifSpecs(
  motif: MotifDefinition,
  tiles: MotifTile[][],
  colorCount: number,
): TileSpec[][] {
  const usesDirectIndices =
    Boolean(motif.exclusivePalette) ||
    Boolean(motif.isCustom) ||
    tiles.some((row) => row.some((tile) => tile.colorSlot >= 4));
  const colorOffset =
    motif.exclusivePalette || motif.isCustom
      ? 0
      : Math.floor(Math.random() * colorCount);
  const stride = usesDirectIndices ? 1 : Math.max(1, Math.floor(colorCount / 4));

  return tiles.map((row) =>
    row.map((tile) => ({
      shape: tile.shape,
      rotation: tile.rotation,
      colorIndex: (colorOffset + tile.colorSlot * stride) % colorCount,
      rotateAxis: getRandomAxis(),
    })),
  );
}

export function rectsOverlap(
  a: { top: number; left: number; rows: number; cols: number },
  b: { top: number; left: number; rows: number; cols: number },
  padding = 0,
): boolean {
  return !(
    a.left + a.cols + padding <= b.left ||
    b.left + b.cols + padding <= a.left ||
    a.top + a.rows + padding <= b.top ||
    b.top + b.rows + padding <= a.top
  );
}

export function motifUsesAnyShape(
  motif: MotifDefinition,
  bannedSet: ReadonlySet<ShapeKind>,
): boolean {
  if (bannedSet.size === 0) return false;
  return motif.tiles.some((row) =>
    row.some((tile) => tile.shape !== 'empty' && bannedSet.has(tile.shape)),
  );
}

function getEligibleMotifs(
  gridRows: number,
  gridCols: number,
  paletteId: PaletteId,
  avoidIds: Set<string>,
  customMotifs: MotifDefinition[] = [],
  hiddenMotifIds: string[] = [],
  cooldowns?: Map<string, number>,
  bannedShapes: ShapeKind[] = [],
): Array<{ motif: MotifDefinition; weight: number }> {
  const now = Date.now();
  const hiddenSet = new Set(hiddenMotifIds);
  const bannedSet = new Set(bannedShapes);
  const allMotifs = [...MOTIFS, ...customMotifs];
  const baseMatching = allMotifs.filter((m) => {
    if (m.exclusivePalette && m.exclusivePalette !== paletteId) return false;
    if (motifUsesAnyShape(m, bannedSet)) return false;
    const minCols = m.tileable ? Math.min(m.cols, 4) : m.cols;
    return m.rows <= gridRows && minCols <= gridCols;
  });

  if (baseMatching.length === 0) return [];

  const visibleMatching = baseMatching.filter((m) => !hiddenSet.has(m.id));
  const matching = visibleMatching.length > 0 ? visibleMatching : baseMatching;

  const nonDuplicate = matching.filter((m) => !avoidIds.has(m.id));
  const available = nonDuplicate.length > 0 ? nonDuplicate : matching;

  // Exclude motifs currently on area-based cooldown; if all are cooling down,
  // gracefully fall back to the ones closest to expiring
  let pool = available;
  if (cooldowns && cooldowns.size > 0) {
    const offCooldown = available.filter((m) => {
      const until = cooldowns.get(m.id);
      return until === undefined || now >= until;
    });
    if (offCooldown.length > 0) {
      pool = offCooldown;
    } else {
      const sortedBySoonest = [...available].sort(
        (a, b) => (cooldowns.get(a.id) ?? 0) - (cooldowns.get(b.id) ?? 0),
      );
      pool = sortedBySoonest.slice(0, Math.min(3, sortedBySoonest.length));
    }
  }

  return pool.map((motif) => ({
    motif,
    // Boost the active theme's exclusive motif and user-created custom motifs
    weight:
      motif.exclusivePalette === paletteId
        ? 3.2
        : motif.isCustom
          ? 2.6
          : 1,
  }));
}

function pickWeightedMotif(
  items: Array<{ motif: MotifDefinition; weight: number }>,
): MotifDefinition | null {
  if (items.length === 0) return null;
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.motif;
  }
  return items[items.length - 1].motif;
}

export interface SpawnOptions {
  gridRows: number;
  gridCols: number;
  paletteId: PaletteId;
  colorCount: number;
  existing: ActiveMotif[];
  customMotifs?: MotifDefinition[];
  hiddenMotifIds?: string[];
  bannedShapes?: ShapeKind[];
  cooldowns?: Map<string, number>;
  /** If true, motif starts already revealed in 'holding' phase (e.g. initial load) */
  instant?: boolean;
  /** Optional anchor coordinate to place the motif near (e.g. on tile click) */
  anchor?: { row: number; col: number };
  /** Prefer spawning the theme's exclusive motif when possible */
  preferExclusive?: boolean;
}

export function spawnMotif(options: SpawnOptions): ActiveMotif | null {
  const {
    gridRows,
    gridCols,
    paletteId,
    colorCount,
    existing,
    customMotifs = [],
    hiddenMotifIds = [],
    bannedShapes = [],
    cooldowns,
    instant = false,
    anchor,
    preferExclusive = false,
  } = options;

  const activeIds = new Set(existing.map((m) => m.motifId));
  let candidates = getEligibleMotifs(
    gridRows,
    gridCols,
    paletteId,
    activeIds,
    customMotifs,
    hiddenMotifIds,
    cooldowns,
    bannedShapes,
  );
  if (candidates.length === 0) return null;

  if (preferExclusive) {
    const exclusive = candidates.filter(
      (c) => c.motif.exclusivePalette === paletteId,
    );
    if (exclusive.length > 0) {
      candidates = exclusive;
    }
  }

  // Try several weighted motif choices to find a clean non-overlapping placement
  const maxAttempts = 12;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const motif = pickWeightedMotif(candidates);
    if (!motif) break;

    const tiles = buildMotifTiles(motif, gridCols);
    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 0;
    if (rows > gridRows || cols > gridCols) continue;

    // Try with 1-tile breathing room first, then 0-tile padding
    for (const padding of [1, 0]) {
      const validPositions: Array<{ top: number; left: number }> = [];

      for (let top = 0; top <= gridRows - rows; top += 1) {
        for (let left = 0; left <= gridCols - cols; left += 1) {
          const rect = { top, left, rows, cols };
          const blocked = existing.some((other) =>
            rectsOverlap(rect, other, padding),
          );
          if (!blocked) {
            validPositions.push({ top, left });
          }
        }
      }

      if (validPositions.length === 0) continue;

      let chosenPos: { top: number; left: number };
      if (anchor) {
        // Pick placement whose center is closest to the clicked tile
        chosenPos = validPositions.reduce((best, pos) => {
          const bestDist = Math.hypot(
            best.top + (rows - 1) / 2 - anchor.row,
            best.left + (cols - 1) / 2 - anchor.col,
          );
          const posDist = Math.hypot(
            pos.top + (rows - 1) / 2 - anchor.row,
            pos.left + (cols - 1) / 2 - anchor.col,
          );
          return posDist < bestDist ? pos : best;
        }, validPositions[0]);
      } else {
        chosenPos =
          validPositions[Math.floor(Math.random() * validPositions.length)];
      }

      const specs = resolveMotifSpecs(motif, tiles, colorCount);
      const allCoords: Array<{ r: number; c: number }> = [];
      for (let dr = 0; dr < rows; dr += 1) {
        for (let dc = 0; dc < cols; dc += 1) {
          allCoords.push({ r: chosenPos.top + dr, c: chosenPos.left + dc });
        }
      }

      // Order reveal outward from motif center with slight organic jitter
      const centerR = chosenPos.top + (rows - 1) / 2;
      const centerC = chosenPos.left + (cols - 1) / 2;
      const orderedReveal = shuffleArray(allCoords).sort((a, b) => {
        const da = Math.hypot(a.r - centerR, a.c - centerC);
        const db = Math.hypot(b.r - centerR, b.c - centerC);
        return da - db + (Math.random() - 0.5) * 0.9;
      });

      const now = Date.now();
      const holdDurationMs = 10000 + Math.floor(Math.random() * 5000);

      if (instant) {
        return {
          id: nanoid(10),
          motifId: motif.id,
          exclusivePalette: motif.exclusivePalette,
          top: chosenPos.top,
          left: chosenPos.left,
          rows,
          cols,
          specs,
          pendingReveal: [],
          pendingDissolve: [],
          ownedKeys: new Set(allCoords.map(({ r, c }) => coordKey(r, c))),
          phase: 'holding',
          holdUntil: now + holdDurationMs,
          createdAt: now,
        };
      }

      return {
        id: nanoid(10),
        motifId: motif.id,
        exclusivePalette: motif.exclusivePalette,
        top: chosenPos.top,
        left: chosenPos.left,
        rows,
        cols,
        specs,
        pendingReveal: orderedReveal,
        pendingDissolve: [],
        ownedKeys: new Set(),
        phase: 'revealing',
        holdUntil: now + holdDurationMs,
        createdAt: now,
      };
    }
  }

  return null;
}

export function getMotifSpecAt(
  motif: ActiveMotif,
  r: number,
  c: number,
): TileSpec | null {
  const dr = r - motif.top;
  const dc = c - motif.left;
  if (dr < 0 || dr >= motif.rows || dc < 0 || dc >= motif.cols) return null;
  return motif.specs[dr][dc];
}
