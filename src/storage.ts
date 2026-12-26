import type { ShapeKind } from './bauhausShapes';
import type { MotifDefinition, MotifTile, Rotation } from './motifs';
import { PALETTES, type PaletteId, type ThemeMode } from './palettes';

const STORAGE_MODE_KEY = 'bauhaus-mode';
const STORAGE_PALETTE_KEY = 'bauhaus-palette';
const STORAGE_CUSTOM_MOTIFS_KEY = 'bauhaus-custom-motifs';
const STORAGE_HIDDEN_MOTIFS_KEY = 'bauhaus-hidden-motifs';
const STORAGE_BANNED_SHAPES_KEY = 'bauhaus-banned-shapes';
const STORAGE_TILE_SIZE_KEY = 'bauhaus-tile-size';

export const MAX_CUSTOM_MOTIFS = 24;

export type TileSizeOption = 'sm' | 'md' | 'lg';

export const TILE_SIZE_PX: Record<TileSizeOption, number> = {
  sm: 72,
  md: 100,
  lg: 132,
};

export interface StoredPreferences {
  mode?: ThemeMode;
  paletteId?: PaletteId;
  tileSize?: TileSizeOption;
  customMotifs?: MotifDefinition[];
  hiddenMotifIds?: string[];
  bannedShapes?: ShapeKind[];
}

interface ChromeStorageArea {
  get: (
    keys: string[],
    callback: (items: Record<string, unknown>) => void,
  ) => void;
  set: (items: Record<string, unknown>, callback?: () => void) => void;
}

interface ChromeStorageChange {
  newValue?: unknown;
  oldValue?: unknown;
}

interface ChromeStorageApi {
  sync?: ChromeStorageArea;
  onChanged?: {
    addListener: (
      listener: (
        changes: Record<string, ChromeStorageChange>,
        areaName: string,
      ) => void,
    ) => void;
    removeListener: (
      listener: (
        changes: Record<string, ChromeStorageChange>,
        areaName: string,
      ) => void,
    ) => void;
  };
}

/** Compact serialized format to stay well under chrome.storage.sync's 8 KB/item limit */
interface CompactMotifRecord {
  id: string;
  n: string;
  r: number;
  c: number;
  t: Array<Array<[ShapeKind, Rotation, number]>>;
}

const VALID_SHAPES = new Set<ShapeKind>([
  'empty',
  'square',
  'circle',
  'ring',
  'quarter',
  'half',
  'triangle',
  'arch',
  'petal',
  'drop',
  'corner',
  'pill',
  'diamond',
  'dots4',
  'hourglass',
]);

const VALID_ROTATIONS = new Set<Rotation>([0, 90, 180, 270]);

function getChromeStorage(): ChromeStorageApi | null {
  const g = globalThis as unknown as {
    chrome?: { storage?: ChromeStorageApi };
  };
  return g.chrome?.storage?.sync ? g.chrome.storage : null;
}

const isValidMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark';

const isValidPalette = (value: unknown): value is PaletteId =>
  typeof value === 'string' && PALETTES.some((p) => p.id === value);

const isValidTileSize = (value: unknown): value is TileSizeOption =>
  value === 'sm' || value === 'md' || value === 'lg';

function parseHiddenMotifIds(raw: unknown): string[] | null {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  return Array.from(
    new Set(parsed.filter((item): item is string => typeof item === 'string')),
  );
}

function parseBannedShapes(raw: unknown): ShapeKind[] | null {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  return Array.from(
    new Set(
      parsed.filter(
        (item): item is ShapeKind =>
          typeof item === 'string' &&
          item !== 'empty' &&
          VALID_SHAPES.has(item as ShapeKind),
      ),
    ),
  );
}

function serializeCustomMotifs(motifs: MotifDefinition[]): CompactMotifRecord[] {
  return motifs.slice(0, MAX_CUSTOM_MOTIFS).map((m) => ({
    id: m.id,
    n: m.name,
    r: m.rows,
    c: m.cols,
    t: m.tiles.map((row) =>
      row.map((tile) => [tile.shape, tile.rotation, tile.colorSlot]),
    ),
  }));
}

function parseCustomMotifs(raw: unknown): MotifDefinition[] | null {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;

  const result: MotifDefinition[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<CompactMotifRecord>;
    if (
      typeof rec.id !== 'string' ||
      typeof rec.n !== 'string' ||
      typeof rec.r !== 'number' ||
      typeof rec.c !== 'number' ||
      !Array.isArray(rec.t) ||
      rec.t.length !== rec.r
    ) {
      continue;
    }

    const tiles: MotifTile[][] = [];
    let valid = true;
    for (const row of rec.t) {
      if (!Array.isArray(row) || row.length !== rec.c) {
        valid = false;
        break;
      }
      const parsedRow: MotifTile[] = [];
      for (const cell of row) {
        if (!Array.isArray(cell) || cell.length < 3) {
          valid = false;
          break;
        }
        const [shape, rotation, colorSlot] = cell;
        if (
          !VALID_SHAPES.has(shape as ShapeKind) ||
          !VALID_ROTATIONS.has(rotation as Rotation) ||
          typeof colorSlot !== 'number'
        ) {
          valid = false;
          break;
        }
        parsedRow.push({
          shape: shape as ShapeKind,
          rotation: rotation as Rotation,
          colorSlot: Math.max(0, Math.floor(colorSlot)),
        });
      }
      if (!valid) break;
      tiles.push(parsedRow);
    }

    if (!valid || tiles.length === 0) continue;
    result.push({
      id: rec.id,
      number: 100 + result.length + 1,
      name: rec.n.trim() || 'Custom Motif',
      category: 'Custom',
      description: 'Saved from Motif Studio.',
      rows: rec.r,
      cols: rec.c,
      tiles,
      isCustom: true,
    });
  }

  return result;
}

/**
 * Synchronous initial read from localStorage (prevents theme flash on load),
 * falling back to OS prefers-color-scheme and Classic palette.
 */
export function readLocalPreferences(): {
  mode: ThemeMode;
  paletteId: PaletteId;
  tileSize: TileSizeOption;
  customMotifs: MotifDefinition[];
  hiddenMotifIds: string[];
  bannedShapes: ShapeKind[];
} {
  let mode: ThemeMode = window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
  let paletteId: PaletteId = 'classic';
  let tileSize: TileSizeOption = 'md';
  let customMotifs: MotifDefinition[] = [];
  let hiddenMotifIds: string[] = [];
  let bannedShapes: ShapeKind[] = [];

  try {
    const savedMode = window.localStorage.getItem(STORAGE_MODE_KEY);
    if (isValidMode(savedMode)) mode = savedMode;

    const savedPalette = window.localStorage.getItem(STORAGE_PALETTE_KEY);
    if (isValidPalette(savedPalette)) paletteId = savedPalette;

    const savedTileSize = window.localStorage.getItem(STORAGE_TILE_SIZE_KEY);
    if (isValidTileSize(savedTileSize)) tileSize = savedTileSize;

    const savedMotifs = window.localStorage.getItem(STORAGE_CUSTOM_MOTIFS_KEY);
    const parsed = parseCustomMotifs(savedMotifs);
    if (parsed) customMotifs = parsed;

    const savedHidden = window.localStorage.getItem(STORAGE_HIDDEN_MOTIFS_KEY);
    const parsedHidden = parseHiddenMotifIds(savedHidden);
    if (parsedHidden) hiddenMotifIds = parsedHidden;

    const savedBanned = window.localStorage.getItem(STORAGE_BANNED_SHAPES_KEY);
    const parsedBanned = parseBannedShapes(savedBanned);
    if (parsedBanned) bannedShapes = parsedBanned;
  } catch {
    // ignore storage errors
  }

  return {
    mode,
    paletteId,
    tileSize,
    customMotifs,
    hiddenMotifIds,
    bannedShapes,
  };
}

/**
 * Writes preference updates to both localStorage (for instant synchronous reads
 * on next tab open) and chrome.storage.sync (for syncing across Chrome devices).
 */
export function savePreferences(prefs: StoredPreferences): void {
  const payload: Record<string, unknown> = {};
  if (prefs.mode) payload[STORAGE_MODE_KEY] = prefs.mode;
  if (prefs.paletteId) payload[STORAGE_PALETTE_KEY] = prefs.paletteId;
  if (prefs.tileSize) payload[STORAGE_TILE_SIZE_KEY] = prefs.tileSize;
  if (prefs.customMotifs) {
    payload[STORAGE_CUSTOM_MOTIFS_KEY] = serializeCustomMotifs(
      prefs.customMotifs,
    );
  }
  if (prefs.hiddenMotifIds) {
    payload[STORAGE_HIDDEN_MOTIFS_KEY] = Array.from(
      new Set(prefs.hiddenMotifIds),
    );
  }
  if (prefs.bannedShapes) {
    payload[STORAGE_BANNED_SHAPES_KEY] = Array.from(
      new Set(prefs.bannedShapes.filter((s) => s !== 'empty')),
    );
  }

  try {
    if (prefs.mode) window.localStorage.setItem(STORAGE_MODE_KEY, prefs.mode);
    if (prefs.paletteId) {
      window.localStorage.setItem(STORAGE_PALETTE_KEY, prefs.paletteId);
    }
    if (prefs.tileSize) {
      window.localStorage.setItem(STORAGE_TILE_SIZE_KEY, prefs.tileSize);
    }
    if (prefs.customMotifs) {
      window.localStorage.setItem(
        STORAGE_CUSTOM_MOTIFS_KEY,
        JSON.stringify(payload[STORAGE_CUSTOM_MOTIFS_KEY]),
      );
    }
    if (prefs.hiddenMotifIds) {
      window.localStorage.setItem(
        STORAGE_HIDDEN_MOTIFS_KEY,
        JSON.stringify(payload[STORAGE_HIDDEN_MOTIFS_KEY]),
      );
    }
    if (prefs.bannedShapes) {
      window.localStorage.setItem(
        STORAGE_BANNED_SHAPES_KEY,
        JSON.stringify(payload[STORAGE_BANNED_SHAPES_KEY]),
      );
    }
  } catch {
    // ignore storage errors
  }

  const chromeStorage = getChromeStorage();
  if (chromeStorage?.sync && Object.keys(payload).length > 0) {
    try {
      chromeStorage.sync.set(payload);
    } catch {
      // ignore extension storage errors
    }
  }
}

/**
 * Hydrates from chrome.storage.sync on startup and subscribes to live updates
 * from both chrome.storage.onChanged (other Chrome devices/tabs) and window
 * storage events (other browser tabs on the web).
 */
export function subscribeToSyncedPreferences(
  onUpdate: (prefs: StoredPreferences) => void,
): () => void {
  const cleanups: Array<() => void> = [];
  const allKeys = [
    STORAGE_MODE_KEY,
    STORAGE_PALETTE_KEY,
    STORAGE_TILE_SIZE_KEY,
    STORAGE_CUSTOM_MOTIFS_KEY,
    STORAGE_HIDDEN_MOTIFS_KEY,
    STORAGE_BANNED_SHAPES_KEY,
  ];

  const chromeStorage = getChromeStorage();
  if (chromeStorage?.sync) {
    try {
      chromeStorage.sync.get(allKeys, (items) => {
        const next: StoredPreferences = {};
        if (isValidMode(items[STORAGE_MODE_KEY])) {
          next.mode = items[STORAGE_MODE_KEY];
          try {
            window.localStorage.setItem(STORAGE_MODE_KEY, next.mode);
          } catch {
            // ignore
          }
        }
        if (isValidPalette(items[STORAGE_PALETTE_KEY])) {
          next.paletteId = items[STORAGE_PALETTE_KEY];
          try {
            window.localStorage.setItem(STORAGE_PALETTE_KEY, next.paletteId);
          } catch {
            // ignore
          }
        }
        if (isValidTileSize(items[STORAGE_TILE_SIZE_KEY])) {
          next.tileSize = items[STORAGE_TILE_SIZE_KEY];
          try {
            window.localStorage.setItem(STORAGE_TILE_SIZE_KEY, next.tileSize);
          } catch {
            // ignore
          }
        }
        if (items[STORAGE_CUSTOM_MOTIFS_KEY] !== undefined) {
          const parsed = parseCustomMotifs(items[STORAGE_CUSTOM_MOTIFS_KEY]);
          if (parsed) {
            next.customMotifs = parsed;
            try {
              window.localStorage.setItem(
                STORAGE_CUSTOM_MOTIFS_KEY,
                JSON.stringify(serializeCustomMotifs(parsed)),
              );
            } catch {
              // ignore
            }
          }
        }
        if (items[STORAGE_HIDDEN_MOTIFS_KEY] !== undefined) {
          const parsedHidden = parseHiddenMotifIds(
            items[STORAGE_HIDDEN_MOTIFS_KEY],
          );
          if (parsedHidden) {
            next.hiddenMotifIds = parsedHidden;
            try {
              window.localStorage.setItem(
                STORAGE_HIDDEN_MOTIFS_KEY,
                JSON.stringify(parsedHidden),
              );
            } catch {
              // ignore
            }
          }
        }
        if (items[STORAGE_BANNED_SHAPES_KEY] !== undefined) {
          const parsedBanned = parseBannedShapes(
            items[STORAGE_BANNED_SHAPES_KEY],
          );
          if (parsedBanned) {
            next.bannedShapes = parsedBanned;
            try {
              window.localStorage.setItem(
                STORAGE_BANNED_SHAPES_KEY,
                JSON.stringify(parsedBanned),
              );
            } catch {
              // ignore
            }
          }
        }
        if (
          next.mode ||
          next.paletteId ||
          next.tileSize ||
          next.customMotifs ||
          next.hiddenMotifIds ||
          next.bannedShapes
        ) {
          onUpdate(next);
        }
      });
    } catch {
      // ignore
    }

    if (chromeStorage.onChanged) {
      const handleChromeChange = (
        changes: Record<string, ChromeStorageChange>,
        areaName: string,
      ) => {
        if (areaName !== 'sync') return;
        const next: StoredPreferences = {};
        if (isValidMode(changes[STORAGE_MODE_KEY]?.newValue)) {
          next.mode = changes[STORAGE_MODE_KEY].newValue;
          try {
            window.localStorage.setItem(STORAGE_MODE_KEY, next.mode);
          } catch {
            // ignore
          }
        }
        if (isValidPalette(changes[STORAGE_PALETTE_KEY]?.newValue)) {
          next.paletteId = changes[STORAGE_PALETTE_KEY].newValue;
          try {
            window.localStorage.setItem(STORAGE_PALETTE_KEY, next.paletteId);
          } catch {
            // ignore
          }
        }
        if (isValidTileSize(changes[STORAGE_TILE_SIZE_KEY]?.newValue)) {
          next.tileSize = changes[STORAGE_TILE_SIZE_KEY].newValue;
          try {
            window.localStorage.setItem(STORAGE_TILE_SIZE_KEY, next.tileSize);
          } catch {
            // ignore
          }
        }
        if (changes[STORAGE_CUSTOM_MOTIFS_KEY]?.newValue !== undefined) {
          const parsed = parseCustomMotifs(
            changes[STORAGE_CUSTOM_MOTIFS_KEY].newValue,
          );
          if (parsed) {
            next.customMotifs = parsed;
            try {
              window.localStorage.setItem(
                STORAGE_CUSTOM_MOTIFS_KEY,
                JSON.stringify(serializeCustomMotifs(parsed)),
              );
            } catch {
              // ignore
            }
          }
        }
        if (changes[STORAGE_HIDDEN_MOTIFS_KEY]?.newValue !== undefined) {
          const parsedHidden = parseHiddenMotifIds(
            changes[STORAGE_HIDDEN_MOTIFS_KEY].newValue,
          );
          if (parsedHidden) {
            next.hiddenMotifIds = parsedHidden;
            try {
              window.localStorage.setItem(
                STORAGE_HIDDEN_MOTIFS_KEY,
                JSON.stringify(parsedHidden),
              );
            } catch {
              // ignore
            }
          }
        }
        if (changes[STORAGE_BANNED_SHAPES_KEY]?.newValue !== undefined) {
          const parsedBanned = parseBannedShapes(
            changes[STORAGE_BANNED_SHAPES_KEY].newValue,
          );
          if (parsedBanned) {
            next.bannedShapes = parsedBanned;
            try {
              window.localStorage.setItem(
                STORAGE_BANNED_SHAPES_KEY,
                JSON.stringify(parsedBanned),
              );
            } catch {
              // ignore
            }
          }
        }
        if (
          next.mode ||
          next.paletteId ||
          next.tileSize ||
          next.customMotifs ||
          next.hiddenMotifIds ||
          next.bannedShapes
        ) {
          onUpdate(next);
        }
      };

      chromeStorage.onChanged.addListener(handleChromeChange);
      cleanups.push(() =>
        chromeStorage.onChanged?.removeListener(handleChromeChange),
      );
    }
  }

  // Also sync across open tabs on the web via localStorage events
  const handleWindowStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_MODE_KEY && isValidMode(e.newValue)) {
      onUpdate({ mode: e.newValue });
    } else if (e.key === STORAGE_PALETTE_KEY && isValidPalette(e.newValue)) {
      onUpdate({ paletteId: e.newValue });
    } else if (e.key === STORAGE_TILE_SIZE_KEY && isValidTileSize(e.newValue)) {
      onUpdate({ tileSize: e.newValue });
    } else if (e.key === STORAGE_CUSTOM_MOTIFS_KEY && e.newValue !== null) {
      const parsed = parseCustomMotifs(e.newValue);
      if (parsed) onUpdate({ customMotifs: parsed });
    } else if (e.key === STORAGE_HIDDEN_MOTIFS_KEY && e.newValue !== null) {
      const parsedHidden = parseHiddenMotifIds(e.newValue);
      if (parsedHidden) onUpdate({ hiddenMotifIds: parsedHidden });
    } else if (e.key === STORAGE_BANNED_SHAPES_KEY && e.newValue !== null) {
      const parsedBanned = parseBannedShapes(e.newValue);
      if (parsedBanned) onUpdate({ bannedShapes: parsedBanned });
    }
  };

  window.addEventListener('storage', handleWindowStorage);
  cleanups.push(() =>
    window.removeEventListener('storage', handleWindowStorage),
  );

  return () => {
    for (const fn of cleanups) fn();
  };
}
