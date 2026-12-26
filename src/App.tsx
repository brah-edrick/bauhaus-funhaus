import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { nanoid } from 'nanoid';
import './App.css';
import {
  generateCoherentGrid,
  pickMatchingReplacement,
  renderBauhausShape,
  type ShapeKind,
  type TileSpec,
} from './bauhausShapes';
import {
  coordKey,
  getMotifLimits,
  getMotifSpecAt,
  recordMotifCooldown,
  rectsOverlap,
  spawnMotif,
  type ActiveMotif,
} from './motifEngine';
import type { MotifDefinition } from './motifs';
import {
  getPaletteById,
  type PaletteId,
  type PaletteVariant,
  type ThemeMode,
} from './palettes';
import {
  readLocalPreferences,
  savePreferences,
  subscribeToSyncedPreferences,
  TILE_SIZE_PX,
  type TileSizeOption,
} from './storage';
import { SettingsCog } from './SettingsCog';
import { MotifsPage } from './MotifsPage';
import { MotifStudioPage } from './MotifStudioPage';

export type AppView = 'canvas' | 'motifs' | 'studio';

const getInitialView = (): AppView => {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (path.endsWith('/studio') || hash === 'studio') return 'studio';
  if (path.endsWith('/motifs') || hash === 'motifs') return 'motifs';
  return 'canvas';
};

const getRandomInt = (from: number, to: number) =>
  Math.floor(Math.random() * (to - from + 1)) + from;

interface TileCell {
  key: string;
  spec: TileSpec;
  fast: boolean;
}

interface CanvasBootstrap {
  cells: TileCell[][];
  motifs: ActiveMotif[];
}

/**
 * Builds a fresh grid with proportional initial motifs already visible (and
 * another queued to slowly reveal if the viewport has room), scaled to grid density.
 */
function buildInitialCanvas(
  rows: number,
  cols: number,
  paletteId: PaletteId,
  colorCount: number,
  customMotifs: MotifDefinition[],
  hiddenMotifIds: string[],
  bannedShapes: ShapeKind[],
  cooldowns?: Map<string, number>,
): CanvasBootstrap {
  const baseSpecs = generateCoherentGrid(rows, cols, colorCount, bannedShapes);
  const cells: TileCell[][] = baseSpecs.map((row) =>
    row.map((spec) => ({ key: nanoid(12), spec, fast: false })),
  );

  const { min: minMotifs, max: maxMotifs } = getMotifLimits(rows, cols);
  const motifs: ActiveMotif[] = [];

  // Place `minMotifs` immediately visible motifs so the screen opens proportionally filled
  for (let i = 0; i < minMotifs; i += 1) {
    const seeded = spawnMotif({
      gridRows: rows,
      gridCols: cols,
      paletteId,
      colorCount,
      existing: motifs,
      customMotifs,
      hiddenMotifIds,
      bannedShapes,
      cooldowns,
      instant: true,
    });
    if (!seeded) break;
    motifs.push(seeded);
    for (let dr = 0; dr < seeded.rows; dr += 1) {
      for (let dc = 0; dc < seeded.cols; dc += 1) {
        const r = seeded.top + dr;
        const c = seeded.left + dc;
        cells[r][c] = {
          key: nanoid(12),
          spec: seeded.specs[dr][dc],
          fast: false,
        };
      }
    }
  }

  // Queue 1–2 additional motifs to slowly crystallize out of surrounding tiles
  const queuedTarget = Math.min(maxMotifs - motifs.length, maxMotifs >= 6 ? 2 : 1);
  for (let i = 0; i < queuedTarget; i += 1) {
    const next = spawnMotif({
      gridRows: rows,
      gridCols: cols,
      paletteId,
      colorCount,
      existing: motifs,
      customMotifs,
      hiddenMotifIds,
      bannedShapes,
      cooldowns,
      instant: false,
    });
    if (!next) break;
    motifs.push(next);
  }

  return { cells, motifs };
}

interface TileFaceProps {
  spec: TileSpec;
  variant: PaletteVariant;
  isFast: boolean;
  tileSizePx: number;
}

const BauhausTile = ({ spec, variant, isFast, tileSizePx }: TileFaceProps) => {
  const color = variant.colors[spec.colorIndex % variant.colors.length];
  const axis = spec.rotateAxis;
  const duration = isFast ? 0.24 : 0.45;

  return (
    <motion.div
      className="tile-shell"
      initial={{ [axis]: -90 }}
      animate={{ [axis]: 0 }}
      exit={{ [axis]: 90 }}
      transition={{ duration, ease: 'easeInOut' }}
      style={{ height: tileSizePx, width: tileSizePx }}
    >
      {spec.shape !== 'empty' && (
        <svg
          className="tile-shape"
          viewBox="0 0 100 100"
          width={tileSizePx}
          height={tileSizePx}
          style={{ transform: `rotate(${spec.rotation}deg)` }}
          aria-hidden="true"
        >
          {renderBauhausShape(spec.shape, color)}
        </svg>
      )}
    </motion.div>
  );
};

interface FlipCardProps {
  row: number;
  col: number;
  cell: TileCell;
  variant: PaletteVariant;
  tileSizePx: number;
  onTileClick: (row: number, col: number) => void;
}

const FlipCard = ({
  row,
  col,
  cell,
  variant,
  tileSizePx,
  onTileClick,
}: FlipCardProps) => (
  <div
    className="flip-card"
    onClick={() => onTileClick(row, col)}
    style={{
      width: tileSizePx,
      height: tileSizePx,
      perspective: tileSizePx * 4,
      perspectiveOrigin: 'center',
    }}
  >
    <AnimatePresence mode="wait">
      <BauhausTile
        key={cell.key}
        spec={cell.spec}
        variant={variant}
        isFast={cell.fast}
        tileSizePx={tileSizePx}
      />
    </AnimatePresence>
  </div>
);

const MOBILE_BREAKPOINT_PX = 640;

const MOBILE_TILE_SIZE_PX: Record<TileSizeOption, number> = {
  sm: 52,
  md: 68,
  lg: 88,
};

function getViewportSize() {
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  return { width: Math.round(width), height: Math.round(height) };
}

function getEffectiveTileSizePx(
  tileSize: TileSizeOption,
  viewportWidth = getViewportSize().width,
): number {
  return viewportWidth <= MOBILE_BREAKPOINT_PX
    ? MOBILE_TILE_SIZE_PX[tileSize]
    : TILE_SIZE_PX[tileSize];
}

function getGridDimensions(tileSize: TileSizeOption) {
  const { width, height } = getViewportSize();
  const effectiveTilePx = getEffectiveTileSizePx(tileSize, width);
  const isMobile = width <= MOBILE_BREAKPOINT_PX;
  const marginX = isMobile ? 20 : effectiveTilePx;
  const marginY = isMobile ? 24 : effectiveTilePx;
  const cols = Math.max(1, Math.floor((width - marginX) / effectiveTilePx));
  const rows = Math.max(1, Math.floor((height - marginY) / effectiveTilePx));
  return { rows, cols, tileSizePx: effectiveTilePx };
}

function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [studioMotifId, setStudioMotifId] = useState<string | null>(null);
  const [initialPrefs] = useState(readLocalPreferences);
  const [mode, setMode] = useState<ThemeMode>(initialPrefs.mode);
  const [paletteId, setPaletteId] = useState<PaletteId>(initialPrefs.paletteId);
  const [tileSize, setTileSize] = useState<TileSizeOption>(initialPrefs.tileSize);
  const [customMotifs, setCustomMotifs] = useState<MotifDefinition[]>(
    initialPrefs.customMotifs,
  );
  const [hiddenMotifIds, setHiddenMotifIds] = useState<string[]>(
    initialPrefs.hiddenMotifIds,
  );
  const [bannedShapes, setBannedShapes] = useState<ShapeKind[]>(
    initialPrefs.bannedShapes,
  );
  const [gridLayout, setGridLayout] = useState(() =>
    getGridDimensions(initialPrefs.tileSize),
  );
  const tileSizePx = gridLayout.tileSizePx;
  const gridSize = { rows: gridLayout.rows, cols: gridLayout.cols };

  const palette = getPaletteById(paletteId);
  const variant = palette[mode];
  const colorCount = variant.colors.length;

  const [initialBootstrap] = useState<CanvasBootstrap>(() =>
    buildInitialCanvas(
      gridSize.rows,
      gridSize.cols,
      paletteId,
      colorCount,
      initialPrefs.customMotifs,
      initialPrefs.hiddenMotifIds,
      initialPrefs.bannedShapes,
    ),
  );

  const [cells, setCells] = useState<TileCell[][]>(initialBootstrap.cells);
  const activeMotifsRef = useRef<ActiveMotif[]>(initialBootstrap.motifs);
  const motifCooldownsRef = useRef<Map<string, number>>(new Map());
  const waveTimersRef = useRef<number[]>([]);
  const customMotifsRef = useRef<MotifDefinition[]>(customMotifs);
  const hiddenMotifIdsRef = useRef<string[]>(hiddenMotifIds);
  const bannedShapesRef = useRef<ShapeKind[]>(bannedShapes);
  const paletteIdRef = useRef<PaletteId>(paletteId);
  const modeRef = useRef<ThemeMode>(mode);
  const colorCountRef = useRef<number>(colorCount);

  useEffect(() => {
    customMotifsRef.current = customMotifs;
    hiddenMotifIdsRef.current = hiddenMotifIds;
    bannedShapesRef.current = bannedShapes;
    paletteIdRef.current = paletteId;
    modeRef.current = mode;
    colorCountRef.current = colorCount;
  }, [customMotifs, hiddenMotifIds, bannedShapes, paletteId, mode, colorCount]);

  const clearWaveTimers = useCallback(() => {
    for (const id of waveTimersRef.current) window.clearTimeout(id);
    waveTimersRef.current = [];
  }, []);

  useEffect(() => clearWaveTimers, [clearWaveTimers]);

  // Listen to browser navigation (back/forward or hash changes)
  useEffect(() => {
    const syncRoute = () => setView(getInitialView());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateTo = useCallback((next: AppView, motifId?: string) => {
    setStudioMotifId(next === 'studio' ? (motifId ?? null) : null);
    if (next === 'canvas') {
      window.history.pushState({}, '', window.location.pathname);
    } else {
      window.location.hash = `#/${next}`;
    }
    setView(next);
  }, []);

  // Sync theme CSS custom properties and mobile browser theme-color
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--canvas', variant.canvas);
    root.style.setProperty('--tile-bg', variant.tileBg);
    root.style.setProperty('--ui-surface', variant.uiSurface);
    root.style.setProperty('--ui-border', variant.uiBorder);
    root.style.setProperty('--ui-text', variant.uiText);
    root.style.setProperty('--ui-muted', variant.uiMuted);
    root.style.setProperty('--ui-accent', variant.uiAccent);
    root.style.setProperty('--ui-hover', variant.uiHover);
    root.style.colorScheme = mode;

    const themeMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (themeMeta) {
      themeMeta.content = variant.canvas;
    }
  }, [variant, mode]);

  const reflowForTileSize = useCallback(
    (nextTileSize: TileSizeOption) => {
      const next = getGridDimensions(nextTileSize);
      clearWaveTimers();
      const fresh = buildInitialCanvas(
        next.rows,
        next.cols,
        paletteIdRef.current,
        colorCountRef.current,
        customMotifsRef.current,
        hiddenMotifIdsRef.current,
        bannedShapesRef.current,
        motifCooldownsRef.current,
      );
      activeMotifsRef.current = fresh.motifs;
      setCells(fresh.cells);
      setGridLayout(next);
    },
    [clearWaveTimers],
  );

  // Reflow canvas & motifs on viewport / mobile visualViewport resize
  useEffect(() => {
    const handleResize = () => {
      const next = getGridDimensions(tileSize);
      setGridLayout((prev) => {
        if (
          prev.rows === next.rows &&
          prev.cols === next.cols &&
          prev.tileSizePx === next.tileSizePx
        ) {
          return prev;
        }
        clearWaveTimers();
        const fresh = buildInitialCanvas(
          next.rows,
          next.cols,
          paletteIdRef.current,
          colorCountRef.current,
          customMotifsRef.current,
          hiddenMotifIdsRef.current,
          bannedShapesRef.current,
          motifCooldownsRef.current,
        );
        activeMotifsRef.current = fresh.motifs;
        setCells(fresh.cells);
        return next;
      });
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, [tileSize, clearWaveTimers]);

  const applyCellUpdates = useCallback(
    (updates: Array<{ r: number; c: number; spec: TileSpec; fast: boolean }>) => {
      if (updates.length === 0) return;
      const updateMap = new Map(
        updates.map((u) => [coordKey(u.r, u.c), u]),
      );
      setCells((prev) =>
        prev.map((row, r) => {
          let rowChanged = false;
          const nextRow = row.map((cell, c) => {
            const u = updateMap.get(coordKey(r, c));
            if (!u) return cell;
            rowChanged = true;
            return { key: nanoid(12), spec: u.spec, fast: u.fast };
          });
          return rowChanged ? nextRow : row;
        }),
      );
    },
    [],
  );

  const flipAmbientCell = useCallback(
    (r: number, c: number, fast: boolean) => {
      setCells((prev) => {
        if (!prev[r]?.[c]) return prev;
        const specGrid = prev.map((row) => row.map((cell) => cell.spec));
        const nextSpec = pickMatchingReplacement(
          specGrid,
          r,
          c,
          colorCount,
          bannedShapesRef.current,
        );
        return prev.map((row, rowIdx) =>
          rowIdx !== r
            ? row
            : row.map((cell, colIdx) =>
                colIdx !== c
                  ? cell
                  : { key: nanoid(12), spec: nextSpec, fast },
              ),
        );
      });
    },
    [colorCount],
  );

  // Motif choreographer: maintains a proportional number of active motifs
  // based on total grid tile count, slowly revealing new ones and dissolving old ones.
  useEffect(() => {
    if (view !== 'canvas') return;

    const { min: minMotifs, max: maxMotifs } = getMotifLimits(
      gridSize.rows,
      gridSize.cols,
    );
    const maxConcurrentReveals = maxMotifs >= 6 ? 2 : 1;
    const targetBaseline = Math.min(
      maxMotifs,
      Math.max(minMotifs + 1, Math.ceil(maxMotifs * 0.65)),
    );

    const tick = window.setInterval(() => {
      const now = Date.now();
      const motifs = activeMotifsRef.current;
      const activePaletteId = paletteIdRef.current;
      const activeColorCount = colorCountRef.current;
      const activeCustomMotifs = customMotifsRef.current;
      const activeHiddenIds = hiddenMotifIdsRef.current;
      const activeBannedShapes = bannedShapesRef.current;
      const cooldowns = motifCooldownsRef.current;
      const tileUpdates: Array<{
        r: number;
        c: number;
        spec: TileSpec;
        fast: boolean;
      }> = [];
      const ambientReleaseCoords: Array<{ r: number; c: number }> = [];

      // 1. Guarantee at least `minMotifs` are active for this viewport/density
      if (motifs.length < minMotifs) {
        const seeded = spawnMotif({
          gridRows: gridSize.rows,
          gridCols: gridSize.cols,
          paletteId: activePaletteId,
          colorCount: activeColorCount,
          existing: motifs,
          customMotifs: activeCustomMotifs,
          hiddenMotifIds: activeHiddenIds,
          bannedShapes: activeBannedShapes,
          cooldowns,
          instant: false,
        });
        if (seeded) motifs.push(seeded);
      }

      // 2. Advance revealing motifs (1 tile per tick for slow crystallization)
      for (const m of motifs) {
        if (m.phase === 'revealing') {
          const nextCoord = m.pendingReveal.shift();
          if (nextCoord) {
            const spec = getMotifSpecAt(m, nextCoord.r, nextCoord.c);
            if (spec) {
              m.ownedKeys.add(coordKey(nextCoord.r, nextCoord.c));
              tileUpdates.push({
                r: nextCoord.r,
                c: nextCoord.c,
                spec,
                fast: false,
              });
            }
          }
          if (m.pendingReveal.length === 0) {
            m.phase = 'holding';
            m.holdUntil = now + 9500 + Math.floor(Math.random() * 5500);
          }
        }
      }

      // 3. Advance dissolving motifs (release 1-2 tiles back to ambient per tick)
      for (let i = motifs.length - 1; i >= 0; i -= 1) {
        const m = motifs[i];
        if (m.phase !== 'dissolving') continue;
        const releaseCount = Math.min(2, m.pendingDissolve.length);
        for (let k = 0; k < releaseCount; k += 1) {
          const coord = m.pendingDissolve.shift();
          if (coord) {
            m.ownedKeys.delete(coordKey(coord.r, coord.c));
            ambientReleaseCoords.push(coord);
          }
        }
        if (m.pendingDissolve.length === 0) {
          motifs.splice(i, 1);
        }
      }

      // 4. Spawn a new motif if under `maxMotifs` and within reveal concurrency
      const revealingCount = motifs.filter((m) => m.phase === 'revealing').length;
      const holdingCount = motifs.filter((m) => m.phase === 'holding').length;
      const shouldSpawnAnother =
        motifs.length < maxMotifs &&
        revealingCount < maxConcurrentReveals &&
        (motifs.length < targetBaseline || Math.random() < 0.28);

      if (shouldSpawnAnother) {
        const spawned = spawnMotif({
          gridRows: gridSize.rows,
          gridCols: gridSize.cols,
          paletteId: activePaletteId,
          colorCount: activeColorCount,
          existing: motifs,
          customMotifs: activeCustomMotifs,
          hiddenMotifIds: activeHiddenIds,
          bannedShapes: activeBannedShapes,
          cooldowns,
          instant: false,
        });
        if (spawned) motifs.push(spawned);
      }

      // 5. Transition expired holding motifs to 'dissolving' ONLY when at least
      //    `minMotifs` other holding motifs remain visible
      const nonDissolving = motifs.filter((m) => m.phase !== 'dissolving');
      if (holdingCount > minMotifs) {
        const expired = nonDissolving
          .filter((m) => m.phase === 'holding' && now >= m.holdUntil)
          .sort((a, b) => a.createdAt - b.createdAt)[0];

        if (expired) {
          recordMotifCooldown(cooldowns, expired, now);
          expired.phase = 'dissolving';
          const coords = Array.from(expired.ownedKeys).map((k) => {
            const [r, c] = k.split('-').map(Number);
            return { r, c };
          });
          expired.pendingDissolve = coords;
        }
      } else if (
        motifs.length <= minMotifs &&
        motifs.length > 0 &&
        motifs.every((m) => m.phase === 'holding')
      ) {
        const oldestExpired = [...motifs]
          .filter((m) => now >= m.holdUntil)
          .sort((a, b) => a.createdAt - b.createdAt)[0];
        if (oldestExpired) {
          // Try spawning another motif first; if space is tight, replace the oldest
          const nextMotif =
            motifs.length < maxMotifs
              ? spawnMotif({
                  gridRows: gridSize.rows,
                  gridCols: gridSize.cols,
                  paletteId: activePaletteId,
                  colorCount: activeColorCount,
                  existing: motifs,
                  customMotifs: activeCustomMotifs,
                  hiddenMotifIds: activeHiddenIds,
                  bannedShapes: activeBannedShapes,
                  cooldowns,
                  instant: false,
                })
              : null;
          if (nextMotif) {
            motifs.push(nextMotif);
          } else {
            recordMotifCooldown(cooldowns, oldestExpired, now);
            const others = motifs.filter((m) => m.id !== oldestExpired.id);
            const replacement = spawnMotif({
              gridRows: gridSize.rows,
              gridCols: gridSize.cols,
              paletteId: activePaletteId,
              colorCount: activeColorCount,
              existing: others,
              customMotifs: activeCustomMotifs,
              hiddenMotifIds: activeHiddenIds,
              bannedShapes: activeBannedShapes,
              cooldowns,
              instant: false,
            });
            if (replacement) {
              activeMotifsRef.current = [...others, replacement];
            }
          }
        }
      }

      if (tileUpdates.length > 0) {
        applyCellUpdates(tileUpdates);
      }

      if (ambientReleaseCoords.length > 0) {
        setCells((prev) => {
          const specGrid = prev.map((row) => row.map((cell) => cell.spec));
          const next = prev.map((row) => [...row]);
          for (const { r, c } of ambientReleaseCoords) {
            if (!next[r]?.[c]) continue;
            const replacement = pickMatchingReplacement(
              specGrid,
              r,
              c,
              activeColorCount,
              activeBannedShapes,
            );
            specGrid[r][c] = replacement;
            next[r][c] = { key: nanoid(12), spec: replacement, fast: false };
          }
          return next;
        });
      }

      // 6. Gentle ambient flip on a single non-motif background tile
      if (Math.random() < 0.55) {
        const occupied = new Set<string>();
        for (const m of activeMotifsRef.current) {
          for (let dr = 0; dr < m.rows; dr += 1) {
            for (let dc = 0; dc < m.cols; dc += 1) {
              occupied.add(coordKey(m.top + dr, m.left + dc));
            }
          }
        }
        for (let tries = 0; tries < 6; tries += 1) {
          const r = getRandomInt(0, gridSize.rows - 1);
          const c = getRandomInt(0, gridSize.cols - 1);
          if (!occupied.has(coordKey(r, c))) {
            flipAmbientCell(r, c, false);
            break;
          }
        }
      }
    }, 650);

    return () => window.clearInterval(tick);
  }, [
    view,
    gridSize.rows,
    gridSize.cols,
    applyCellUpdates,
    flipAmbientCell,
  ]);

  const releaseMotifTilesToAmbient = useCallback(
    (
      evicted: ActiveMotif[],
      nextColorCount: number,
      activeBanned: ShapeKind[] = bannedShapesRef.current,
    ) => {
      const coords: Array<{ r: number; c: number }> = [];
      for (const m of evicted) {
        for (let dr = 0; dr < m.rows; dr += 1) {
          for (let dc = 0; dc < m.cols; dc += 1) {
            coords.push({ r: m.top + dr, c: m.left + dc });
          }
        }
      }
      if (coords.length === 0) return;
      setCells((prev) => {
        const specGrid = prev.map((row) => row.map((cell) => cell.spec));
        const next = prev.map((row) => [...row]);
        for (const { r, c } of coords) {
          if (!next[r]?.[c]) continue;
          const replacement = pickMatchingReplacement(
            specGrid,
            r,
            c,
            nextColorCount,
            activeBanned,
          );
          specGrid[r][c] = replacement;
          next[r][c] = { key: nanoid(12), spec: replacement, fast: true };
        }
        return next;
      });
    },
    [],
  );

  // Clicking a tile summons a fresh motif around that spot with a radial flip
  // while respecting the proportional active motif cap for this grid size
  const handleTileClick = useCallback(
    (r: number, c: number) => {
      clearWaveTimers();

      const { max: maxMotifs } = getMotifLimits(gridSize.rows, gridSize.cols);
      const previousMotifs = activeMotifsRef.current;
      const surviving = previousMotifs.filter((m) => m.phase !== 'dissolving');
      const cooldowns = motifCooldownsRef.current;

      // Try placing a motif anchored near (r, c) without overlapping surviving ones;
      // if crowded, evict oldest/overlapping ones so the click always summons a motif
      let kept = maxMotifs > 1 ? surviving.slice(-(maxMotifs - 1)) : [];
      let summoned = spawnMotif({
        gridRows: gridSize.rows,
        gridCols: gridSize.cols,
        paletteId,
        colorCount,
        existing: kept,
        customMotifs,
        hiddenMotifIds,
        bannedShapes,
        cooldowns,
        anchor: { row: r, col: c },
        instant: false,
      });

      if (!summoned) {
        // Evict any motif overlapping the click point and retry
        kept = kept.filter(
          (m) =>
            !rectsOverlap(
              m,
              { top: Math.max(0, r - 1), left: Math.max(0, c - 1), rows: 3, cols: 3 },
              0,
            ),
        );
        summoned = spawnMotif({
          gridRows: gridSize.rows,
          gridCols: gridSize.cols,
          paletteId,
          colorCount,
          existing: kept,
          customMotifs,
          hiddenMotifIds,
          bannedShapes,
          cooldowns,
          anchor: { row: r, col: c },
          instant: false,
        });
      }

      if (!summoned) {
        kept = [];
        summoned = spawnMotif({
          gridRows: gridSize.rows,
          gridCols: gridSize.cols,
          paletteId,
          colorCount,
          existing: [],
          customMotifs,
          hiddenMotifIds,
          bannedShapes,
          cooldowns,
          anchor: { row: r, col: c },
          instant: false,
        });
      }

      if (!summoned) return;

      // Mark summoned motif as holding immediately after its crisp radial wave
      const allCoords: Array<{ r: number; c: number }> = [];
      for (let dr = 0; dr < summoned.rows; dr += 1) {
        for (let dc = 0; dc < summoned.cols; dc += 1) {
          const tr = summoned.top + dr;
          const tc = summoned.left + dc;
          allCoords.push({ r: tr, c: tc });
          summoned.ownedKeys.add(coordKey(tr, tc));
        }
      }
      summoned.pendingReveal = [];
      summoned.phase = 'holding';
      summoned.holdUntil = Date.now() + 11000;

      // Enforce proportional cap <= maxMotifs, put evicted viewed motifs on cooldown
      const nextMotifs = [...kept, summoned].slice(-maxMotifs);
      const nextIds = new Set(nextMotifs.map((m) => m.id));
      const evicted = previousMotifs.filter((m) => !nextIds.has(m.id));
      for (const m of evicted) {
        if (m.phase === 'holding') recordMotifCooldown(cooldowns, m);
      }
      activeMotifsRef.current = nextMotifs;
      releaseMotifTilesToAmbient(evicted, colorCount);

      for (const { r: tr, c: tc } of allCoords) {
        const spec = getMotifSpecAt(summoned, tr, tc);
        if (!spec) continue;
        const dist = Math.hypot(tr - r, tc - c);
        const delay = Math.round(dist * 55);
        const timerId = window.setTimeout(() => {
          applyCellUpdates([{ r: tr, c: tc, spec, fast: true }]);
        }, delay);
        waveTimersRef.current.push(timerId);
      }
    },
    [
      gridSize.rows,
      gridSize.cols,
      paletteId,
      colorCount,
      customMotifs,
      hiddenMotifIds,
      bannedShapes,
      clearWaveTimers,
      applyCellUpdates,
      releaseMotifTilesToAmbient,
    ],
  );

  // Shuffle: cleanly regenerate the full grid with 1 immediate motif + 1 revealing
  const handleShuffle = useCallback(() => {
    clearWaveTimers();
    for (const m of activeMotifsRef.current) {
      if (m.phase === 'holding') {
        recordMotifCooldown(motifCooldownsRef.current, m);
      }
    }
    const fresh = buildInitialCanvas(
      gridSize.rows,
      gridSize.cols,
      paletteId,
      colorCount,
      customMotifs,
      hiddenMotifIds,
      bannedShapes,
      motifCooldownsRef.current,
    );
    activeMotifsRef.current = fresh.motifs;

    const centerR = Math.floor(gridSize.rows / 2);
    const centerC = Math.floor(gridSize.cols / 2);

    for (let r = 0; r < gridSize.rows; r += 1) {
      for (let c = 0; c < gridSize.cols; c += 1) {
        const delay = Math.round(Math.hypot(r - centerR, c - centerC) * 45);
        const nextCell = fresh.cells[r][c];
        const timerId = window.setTimeout(() => {
          applyCellUpdates([{ r, c, spec: nextCell.spec, fast: true }]);
        }, delay);
        waveTimersRef.current.push(timerId);
      }
    }
  }, [
    gridSize.rows,
    gridSize.cols,
    paletteId,
    colorCount,
    customMotifs,
    hiddenMotifIds,
    bannedShapes,
    clearWaveTimers,
    applyCellUpdates,
  ]);

  const applyPaletteToActiveMotifs = useCallback(
    (next: PaletteId, activeMode: ThemeMode) => {
      const nextColorCount = getPaletteById(next)[activeMode].colors.length;
      const previousMotifs = activeMotifsRef.current;
      const compatible = previousMotifs.filter(
        (m) => !m.exclusivePalette || m.exclusivePalette === next,
      );

      const hasNewExclusive = compatible.some(
        (m) => m.exclusivePalette === next,
      );

      const { max: maxMotifs } = getMotifLimits(gridSize.rows, gridSize.cols);
      let nextMotifs = compatible;
      if (!hasNewExclusive) {
        const trimmed =
          maxMotifs > 1 ? compatible.slice(-(maxMotifs - 1)) : [];
        const themeMotif = spawnMotif({
          gridRows: gridSize.rows,
          gridCols: gridSize.cols,
          paletteId: next,
          colorCount: nextColorCount,
          existing: trimmed,
          customMotifs,
          hiddenMotifIds,
          bannedShapes,
          cooldowns: motifCooldownsRef.current,
          instant: false,
          preferExclusive: true,
        });
        if (themeMotif) {
          nextMotifs = [...trimmed, themeMotif];
        }
      }

      const nextIds = new Set(nextMotifs.map((m) => m.id));
      const evicted = previousMotifs.filter((m) => !nextIds.has(m.id));
      activeMotifsRef.current = nextMotifs;
      releaseMotifTilesToAmbient(evicted, nextColorCount);
    },
    [
      gridSize.rows,
      gridSize.cols,
      customMotifs,
      hiddenMotifIds,
      bannedShapes,
      releaseMotifTilesToAmbient,
    ],
  );

  const applyPaletteRef = useRef(applyPaletteToActiveMotifs);
  useEffect(() => {
    applyPaletteRef.current = applyPaletteToActiveMotifs;
  }, [applyPaletteToActiveMotifs]);

  const reflowForTileSizeRef = useRef(reflowForTileSize);
  useEffect(() => {
    reflowForTileSizeRef.current = reflowForTileSize;
  }, [reflowForTileSize]);

  // Hydrate once from chrome.storage.sync (when running as an extension) and
  // subscribe to live updates from other tabs / synced Chrome devices
  useEffect(() => {
    return subscribeToSyncedPreferences((prefs) => {
      if (prefs.mode) setMode(prefs.mode);
      if (prefs.customMotifs) setCustomMotifs(prefs.customMotifs);
      if (prefs.hiddenMotifIds) setHiddenMotifIds(prefs.hiddenMotifIds);
      if (prefs.bannedShapes) setBannedShapes(prefs.bannedShapes);
      if (prefs.tileSize) {
        setTileSize((prev) => {
          if (prev === prefs.tileSize) return prev;
          reflowForTileSizeRef.current(prefs.tileSize!);
          return prefs.tileSize!;
        });
      }
      if (prefs.paletteId) {
        setPaletteId((prev) => {
          if (prev === prefs.paletteId) return prev;
          applyPaletteRef.current(
            prefs.paletteId!,
            prefs.mode ?? modeRef.current,
          );
          return prefs.paletteId!;
        });
      }
    });
  }, []);

  const handleTileSizeChange = useCallback(
    (next: TileSizeOption) => {
      setTileSize((prev) => {
        if (prev === next) return prev;
        savePreferences({ tileSize: next });
        reflowForTileSize(next);
        return next;
      });
    },
    [reflowForTileSize],
  );

  const handleSaveCustomMotif = useCallback((motif: MotifDefinition) => {
    setCustomMotifs((prev) => {
      const exists = prev.some((m) => m.id === motif.id);
      const next = exists
        ? prev.map((m) => (m.id === motif.id ? motif : m))
        : [...prev, motif];
      savePreferences({ customMotifs: next });
      return next;
    });
  }, []);

  const handleDeleteCustomMotif = useCallback((id: string) => {
    setCustomMotifs((prev) => {
      const next = prev.filter((m) => m.id !== id);
      savePreferences({ customMotifs: next });
      return next;
    });
    setHiddenMotifIds((prev) => {
      if (!prev.includes(id)) return prev;
      const next = prev.filter((hiddenId) => hiddenId !== id);
      savePreferences({ hiddenMotifIds: next });
      return next;
    });
  }, []);

  const handleToggleHideMotif = useCallback(
    (motifId: string) => {
      setHiddenMotifIds((prev) => {
        const isCurrentlyHidden = prev.includes(motifId);
        const next = isCurrentlyHidden
          ? prev.filter((id) => id !== motifId)
          : [...prev, motifId];
        savePreferences({ hiddenMotifIds: next });

        // If newly hidden and currently displayed on the canvas, dissolve it immediately
        if (!isCurrentlyHidden) {
          const previous = activeMotifsRef.current;
          const evicted = previous.filter((m) => m.motifId === motifId);
          if (evicted.length > 0) {
            activeMotifsRef.current = previous.filter(
              (m) => m.motifId !== motifId,
            );
            releaseMotifTilesToAmbient(evicted, colorCountRef.current);
          }
        }
        return next;
      });
    },
    [releaseMotifTilesToAmbient],
  );

  const handleUnhideAllMotifs = useCallback(() => {
    setHiddenMotifIds([]);
    savePreferences({ hiddenMotifIds: [] });
  }, []);

  const handleToggleBanShape = useCallback(
    (shape: ShapeKind) => {
      if (shape === 'empty') return;
      setBannedShapes((prev) => {
        const isBanned = prev.includes(shape);
        const next = isBanned
          ? prev.filter((s) => s !== shape)
          : [...prev, shape];
        bannedShapesRef.current = next;
        savePreferences({ bannedShapes: next });

        if (!isBanned) {
          // Immediately evict any active motif using the newly banned shape
          const bannedSet = new Set(next);
          const previousMotifs = activeMotifsRef.current;
          const evicted = previousMotifs.filter((m) =>
            m.specs.some((row) =>
              row.some((tile) => bannedSet.has(tile.shape)),
            ),
          );
          if (evicted.length > 0) {
            const evictedIds = new Set(evicted.map((m) => m.id));
            activeMotifsRef.current = previousMotifs.filter(
              (m) => !evictedIds.has(m.id),
            );
          }

          // Re-roll all tiles on screen that currently use the newly banned shape
          setCells((prevCells) => {
            const specGrid = prevCells.map((row) => row.map((cell) => cell.spec));
            const updated = prevCells.map((row) => [...row]);
            let changed = false;
            for (let r = 0; r < updated.length; r += 1) {
              for (let c = 0; c < updated[r].length; c += 1) {
                if (bannedSet.has(updated[r][c].spec.shape)) {
                  const replacement = pickMatchingReplacement(
                    specGrid,
                    r,
                    c,
                    colorCountRef.current,
                    next,
                  );
                  specGrid[r][c] = replacement;
                  updated[r][c] = {
                    key: nanoid(12),
                    spec: replacement,
                    fast: true,
                  };
                  changed = true;
                }
              }
            }
            return changed ? updated : prevCells;
          });
        }

        return next;
      });
    },
    [],
  );

  const handleResetBannedShapes = useCallback(() => {
    bannedShapesRef.current = [];
    setBannedShapes([]);
    savePreferences({ bannedShapes: [] });
  }, []);

  const handleModeChange = useCallback((next: ThemeMode) => {
    setMode(next);
    savePreferences({ mode: next });
  }, []);

  // When switching color palettes, swap out any exclusive motif from a previous
  // theme and introduce the newly selected theme's exclusive motif!
  const handlePaletteChange = useCallback(
    (next: PaletteId) => {
      setPaletteId(next);
      savePreferences({ paletteId: next });
      applyPaletteToActiveMotifs(next, mode);
    },
    [mode, applyPaletteToActiveMotifs],
  );

  return (
    <>
      {view === 'studio' ? (
        <MotifStudioPage
          key={studioMotifId ?? 'new-studio'}
          paletteId={paletteId}
          variant={variant}
          customMotifs={customMotifs}
          initialMotifId={studioMotifId}
          onSelectPalette={handlePaletteChange}
          onSaveCustomMotif={handleSaveCustomMotif}
          onNavigateCanvas={() => navigateTo('canvas')}
          onNavigateMotifs={() => navigateTo('motifs')}
        />
      ) : view === 'motifs' ? (
        <MotifsPage
          mode={mode}
          variant={variant}
          customMotifs={customMotifs}
          hiddenMotifIds={hiddenMotifIds}
          bannedShapes={bannedShapes}
          onSelectPalette={handlePaletteChange}
          onDeleteCustomMotif={handleDeleteCustomMotif}
          onToggleHideMotif={handleToggleHideMotif}
          onUnhideAllMotifs={handleUnhideAllMotifs}
          onToggleBanShape={handleToggleBanShape}
          onResetBannedShapes={handleResetBannedShapes}
          onNavigateCanvas={() => navigateTo('canvas')}
          onNavigateStudio={(id) => navigateTo('studio', id)}
        />
      ) : (
        <div className="app-root">
          <div className="tile-grid">
            {cells.map((row, rowIdx) => (
              <div className="tile-row" key={rowIdx}>
                {row.map((cell, colIdx) => (
                  <FlipCard
                    key={`${rowIdx}-${colIdx}`}
                    row={rowIdx}
                    col={colIdx}
                    cell={cell}
                    variant={variant}
                    tileSizePx={tileSizePx}
                    onTileClick={handleTileClick}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <SettingsCog
        mode={mode}
        onModeChange={handleModeChange}
        paletteId={paletteId}
        onPaletteChange={handlePaletteChange}
        tileSize={tileSize}
        onTileSizeChange={handleTileSizeChange}
        onShuffle={handleShuffle}
        view={view}
        showMotifsCatalog
        onNavigate={navigateTo}
      />
    </>
  );
}

export default App;
