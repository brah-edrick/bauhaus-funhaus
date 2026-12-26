import { useCallback, useEffect, useState } from 'react';
import { nanoid } from 'nanoid';
import { renderBauhausShape, type ShapeKind } from './bauhausShapes';
import {
  MOTIFS,
  type MotifDefinition,
  type MotifTile,
  type Rotation,
} from './motifs';
import {
  PALETTES,
  type PaletteId,
  type PaletteVariant,
} from './palettes';
import { MAX_CUSTOM_MOTIFS } from './storage';

interface MotifStudioPageProps {
  paletteId: PaletteId;
  variant: PaletteVariant;
  customMotifs: MotifDefinition[];
  initialMotifId?: string | null;
  onSelectPalette: (id: PaletteId) => void;
  onSaveCustomMotif: (motif: MotifDefinition) => void;
  onNavigateCanvas: () => void;
  onNavigateMotifs: () => void;
}

const isDev = import.meta.env.DEV;

const BANK_SHAPES: Array<{ shape: ShapeKind; label: string }> = [
  { shape: 'square', label: 'Square' },
  { shape: 'circle', label: 'Circle' },
  { shape: 'ring', label: 'Ring' },
  { shape: 'quarter', label: 'Quarter' },
  { shape: 'half', label: 'Half' },
  { shape: 'triangle', label: 'Triangle' },
  { shape: 'arch', label: 'Arch' },
  { shape: 'petal', label: 'Petal' },
  { shape: 'drop', label: 'Drop' },
  { shape: 'corner', label: 'Corner' },
  { shape: 'pill', label: 'Pill' },
  { shape: 'diamond', label: 'Diamond' },
  { shape: 'dots4', label: '4 Dots' },
  { shape: 'hourglass', label: 'Hourglass' },
];

const EMPTY_TILE: MotifTile = { shape: 'empty', rotation: 0, colorSlot: 0 };

const MIN_COLS = 1;
const MAX_COLS = 8;
const MIN_ROWS = 1;
const MAX_ROWS = 6;

const createGrid = (
  rows: number,
  cols: number,
  prev?: MotifTile[][],
): MotifTile[][] =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev?.[r]?.[c] ?? { ...EMPTY_TILE }),
  );

const rotateStep = (rot: Rotation, delta: 90 | -90): Rotation =>
  ((((rot + delta) % 360) + 360) % 360) as Rotation;

const getStudioTileSize = (
  rows: number,
  cols: number,
  viewportWidth: number,
) => {
  const isCompact = viewportWidth <= 640;
  const maxHeightBudget = isCompact ? 320 : 420;
  const maxWidthBudget = isCompact
    ? Math.max(220, viewportWidth - 68)
    : Math.min(560, viewportWidth - 340);
  const byHeight = Math.floor(maxHeightBudget / Math.max(rows, 3));
  const byWidth = Math.floor(maxWidthBudget / Math.max(cols, isCompact ? 1 : 3));
  const minPx = isCompact ? 34 : 44;
  return Math.max(minPx, Math.min(92, byHeight, byWidth));
};

type DragPayload =
  | { source: 'bank'; shape: ShapeKind }
  | { source: 'cell'; row: number; col: number };

function buildInitialEditorState(
  initialMotifId: string | null | undefined,
  customMotifs: MotifDefinition[],
  colorCount: number,
) {
  if (initialMotifId) {
    const custom = customMotifs.find((m) => m.id === initialMotifId);
    if (custom) {
      return {
        rows: custom.rows,
        cols: custom.cols,
        grid: custom.tiles.map((row) =>
          row.map((tile) => ({
            ...tile,
            colorSlot: tile.colorSlot % colorCount,
          })),
        ),
        editingId: custom.id,
        motifName: custom.name,
      };
    }
  }
  return {
    rows: 3,
    cols: 3,
    grid: createGrid(3, 3),
    editingId: null as string | null,
    motifName: '',
  };
}

export function MotifStudioPage({
  paletteId,
  variant,
  customMotifs,
  initialMotifId,
  onSelectPalette,
  onSaveCustomMotif,
  onNavigateCanvas,
  onNavigateMotifs,
}: MotifStudioPageProps) {
  const colors = variant.colors;
  const [initialState] = useState(() =>
    buildInitialEditorState(initialMotifId, customMotifs, colors.length),
  );

  const [rows, setRows] = useState(initialState.rows);
  const [cols, setCols] = useState(initialState.cols);
  const [grid, setGrid] = useState<MotifTile[][]>(initialState.grid);
  const [editingId, setEditingId] = useState<string | null>(
    initialState.editingId,
  );
  const [motifName, setMotifName] = useState(initialState.motifName);
  const [selectedCell, setSelectedCell] = useState<{
    row: number;
    col: number;
  } | null>(null);
  const [brushShape, setBrushShape] = useState<ShapeKind>('quarter');
  const [activeColorSlot, setActiveColorSlot] = useState(0);
  const [showGrid, setShowGrid] = useState(true);
  const [dragSource, setDragSource] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const tileSize = getStudioTileSize(rows, cols, viewportWidth);

  const selectedTile =
    selectedCell && grid[selectedCell.row]?.[selectedCell.col]
      ? grid[selectedCell.row][selectedCell.col]
      : null;

  const hasAnyTile = grid.some((row) =>
    row.some((tile) => tile.shape !== 'empty'),
  );
  const isAtLimit = !editingId && customMotifs.length >= MAX_CUSTOM_MOTIFS;

  const updateDimensions = (nextRows: number, nextCols: number) => {
    const clampedR = Math.max(MIN_ROWS, Math.min(MAX_ROWS, nextRows));
    const clampedC = Math.max(MIN_COLS, Math.min(MAX_COLS, nextCols));
    setRows(clampedR);
    setCols(clampedC);
    setGrid((prev) => createGrid(clampedR, clampedC, prev));
    setSelectedCell((prev) =>
      prev && prev.row < clampedR && prev.col < clampedC ? prev : null,
    );
  };

  const rotateCell = useCallback((r: number, c: number, delta: 90 | -90) => {
    setGrid((prev) =>
      prev.map((row, rIdx) =>
        rIdx !== r
          ? row
          : row.map((tile, cIdx) =>
              cIdx !== c || tile.shape === 'empty'
                ? tile
                : { ...tile, rotation: rotateStep(tile.rotation, delta) },
            ),
      ),
    );
  }, []);

  const clearCell = useCallback((r: number, c: number) => {
    setGrid((prev) =>
      prev.map((row, rIdx) =>
        rIdx !== r
          ? row
          : row.map((tile, cIdx) => (cIdx !== c ? tile : { ...EMPTY_TILE })),
      ),
    );
  }, []);

  const placeTile = useCallback(
    (r: number, c: number, shape: ShapeKind, colorSlot: number) => {
      setGrid((prev) =>
        prev.map((row, rIdx) =>
          rIdx !== r
            ? row
            : row.map((tile, cIdx) =>
                cIdx !== c
                  ? tile
                  : shape === 'empty'
                    ? { ...EMPTY_TILE }
                    : { shape, rotation: 0, colorSlot },
              ),
        ),
      );
      setSelectedCell(shape === 'empty' ? null : { row: r, col: c });
    },
    [],
  );

  const swapCells = useCallback(
    (fromR: number, fromC: number, toR: number, toC: number) => {
      if (fromR === toR && fromC === toC) return;
      setGrid((prev) => {
        const next = prev.map((row) => [...row]);
        const temp = next[fromR][fromC];
        next[fromR][fromC] = next[toR][toC];
        next[toR][toC] = temp;
        return next;
      });
      setSelectedCell({ row: toR, col: toC });
    },
    [],
  );

  // Keyboard shortcuts for selected placed tile: R / Shift+R to rotate, Delete/Backspace to clear
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!selectedCell) return;

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateCell(selectedCell.row, selectedCell.col, e.shiftKey ? -90 : 90);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        clearCell(selectedCell.row, selectedCell.col);
        setSelectedCell(null);
      } else if (e.key === 'Escape') {
        setSelectedCell(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell, rotateCell, clearCell]);

  const handleSwatchClick = (colorIdx: number) => {
    setActiveColorSlot(colorIdx);
    if (selectedCell && selectedTile && selectedTile.shape !== 'empty') {
      setGrid((prev) =>
        prev.map((row, rIdx) =>
          rIdx !== selectedCell.row
            ? row
            : row.map((tile, cIdx) =>
                cIdx !== selectedCell.col
                  ? tile
                  : { ...tile, colorSlot: colorIdx },
              ),
        ),
      );
    }
  };

  const handleCellClick = (r: number, c: number) => {
    const tile = grid[r][c];
    if (tile.shape === 'empty') {
      placeTile(r, c, brushShape, activeColorSlot);
    } else {
      setSelectedCell({ row: r, col: c });
      setActiveColorSlot(tile.colorSlot % colors.length);
    }
  };

  const handleCellDoubleClick = (r: number, c: number) => {
    if (grid[r][c].shape !== 'empty') {
      rotateCell(r, c, 90);
    }
  };

  const handleDropOnCell = (e: React.DragEvent, toR: number, toC: number) => {
    e.preventDefault();
    setDropTarget(null);

    let payload = dragSource;
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData('application/json');
        if (raw) payload = JSON.parse(raw) as DragPayload;
      } catch {
        // ignore invalid drag payload
      }
    }

    if (!payload) return;

    if (payload.source === 'bank') {
      setBrushShape(payload.shape);
      placeTile(toR, toC, payload.shape, activeColorSlot);
    } else if (payload.source === 'cell') {
      swapCells(payload.row, payload.col, toR, toC);
    }

    setDragSource(null);
  };

  const loadMotifIntoEditor = (found: MotifDefinition, asEdit: boolean) => {
    const usesDirectIndices =
      Boolean(found.exclusivePalette) ||
      Boolean(found.isCustom) ||
      found.tiles.some((row) => row.some((tile) => tile.colorSlot >= 4));
    const stride = usesDirectIndices
      ? 1
      : Math.max(1, Math.floor(colors.length / 4));
    const loadedGrid: MotifTile[][] = found.tiles.map((row) =>
      row.map((tile) => ({
        shape: tile.shape,
        rotation: tile.rotation,
        colorSlot: (tile.colorSlot * stride) % colors.length,
      })),
    );
    setRows(found.rows);
    setCols(found.cols);
    setGrid(loadedGrid);
    setEditingId(asEdit ? found.id : null);
    setMotifName(asEdit ? found.name : `${found.name} Remix`);
    setSelectedCell(null);
  };

  const handleLoadExisting = (motifId: string) => {
    const custom = customMotifs.find((m) => m.id === motifId);
    if (custom) {
      loadMotifIntoEditor(custom, true);
      return;
    }
    const builtIn = MOTIFS.find((m) => m.id === motifId);
    if (builtIn) {
      loadMotifIntoEditor(builtIn, false);
    }
  };

  const handleSave = () => {
    if (!hasAnyTile || isAtLimit) return;
    const id = editingId ?? `custom-${nanoid(8)}`;
    const defaultName = `My Motif ${customMotifs.length + 1}`;
    const trimmedName = motifName.trim() || defaultName;
    const motif: MotifDefinition = {
      id,
      number: 100 + customMotifs.length + 1,
      name: trimmedName,
      category: 'Custom',
      description: 'Saved from Motif Studio.',
      rows,
      cols,
      tiles: grid.map((row) => row.map((tile) => ({ ...tile }))),
      isCustom: true,
    };
    onSaveCustomMotif(motif);
    setEditingId(id);
    setMotifName(trimmedName);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleNewBlank = () => {
    setEditingId(null);
    setMotifName('');
    setGrid(createGrid(rows, cols));
    setSelectedCell(null);
  };

  const handleCopyCode = async () => {
    const displayName = motifName.trim() || 'Custom Motif';
    const slug =
      displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'custom-motif';

    const rowsCode = grid
      .map(
        (row) =>
          `      [${row
            .map((tile) => `t('${tile.shape}', ${tile.rotation}, ${tile.colorSlot})`)
            .join(', ')}],`,
      )
      .join('\n');

    const snippet = `{
    id: '${slug}',
    name: '${displayName.replace(/'/g, "\\'")}',
    category: 'Playful',
    description: '',
    rows: ${rows},
    cols: ${cols},
    tiles: [
${rowsCode}
    ],
  },`;

    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="studio-page">
      {/* Compact Single-Row Header */}
      <header className="studio-header">
        <div className="studio-header-left">
          <button
            type="button"
            className="bauhaus-nav-btn"
            onClick={onNavigateCanvas}
          >
            ← Canvas
          </button>
          <button
            type="button"
            className="bauhaus-nav-btn"
            onClick={onNavigateMotifs}
          >
            {customMotifs.length > 0
              ? `Motifs (${customMotifs.length})`
              : 'Motifs'}
          </button>
          <h1 className="studio-title">MOTIF STUDIO</h1>
        </div>

        <div className="studio-header-actions">
          <select
            className="studio-select"
            aria-label="Load a motif to edit or remix"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                handleLoadExisting(e.target.value);
                e.target.value = '';
              }
            }}
          >
            <option value="" disabled>
              Load Motif…
            </option>
            {customMotifs.length > 0 && (
              <optgroup label="My Saved Motifs">
                {customMotifs.map((m) => (
                  <option key={m.id} value={m.id}>
                    ★ {m.name} ({m.cols}×{m.rows})
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Built-in Motifs">
              {MOTIFS.map((m) => (
                <option key={m.id} value={m.id}>
                  {String(m.number).padStart(2, '0')} · {m.name} ({m.cols}×{m.rows})
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            className={`bauhaus-nav-btn ${showGrid ? 'active' : ''}`}
            onClick={() => setShowGrid((prev) => !prev)}
            aria-pressed={showGrid}
          >
            {showGrid ? 'Grid On' : 'Grid Off'}
          </button>

          <button
            type="button"
            className="bauhaus-nav-btn"
            onClick={handleNewBlank}
          >
            {editingId ? '+ New' : 'Clear'}
          </button>

          <button
            type="button"
            className={`bauhaus-nav-btn studio-save-btn ${savedNotice ? 'active' : ''}`}
            onClick={handleSave}
            disabled={!hasAnyTile || isAtLimit}
            title={
              isAtLimit
                ? `Maximum ${MAX_CUSTOM_MOTIFS} saved motifs reached`
                : 'Save motif to appear on your canvas & catalog'
            }
          >
            {savedNotice
              ? 'Saved ✓'
              : editingId
                ? 'Update Motif'
                : 'Save Motif'}
          </button>

          {isDev && (
            <button
              type="button"
              className={`bauhaus-nav-btn ${copied ? 'active' : ''}`}
              onClick={handleCopyCode}
            >
              {copied ? 'Copied ✓' : 'Copy TS'}
            </button>
          )}
        </div>
      </header>

      {/* Top Horizontal Controls Bar: Name + Grid Size + Colors */}
      <section className="studio-top-bar" aria-label="Canvas controls">
        <div className="top-bar-group top-bar-name">
          <label className="settings-label" htmlFor="studio-motif-name">
            Name
          </label>
          <input
            id="studio-motif-name"
            type="text"
            className="studio-name-input"
            value={motifName}
            onChange={(e) => setMotifName(e.target.value)}
            placeholder="Name your motif…"
            maxLength={32}
          />
        </div>

        <div className="top-bar-divider" aria-hidden="true" />

        <div className="top-bar-group">
          <span className="settings-label">Size</span>
          <div className="studio-size-inline">
            <div className="stepper-group compact">
              <span className="stepper-axis">W</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => updateDimensions(rows, cols - 1)}
                disabled={cols <= MIN_COLS}
                aria-label="Decrease columns"
              >
                −
              </button>
              <span className="stepper-value">{cols}</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => updateDimensions(rows, cols + 1)}
                disabled={cols >= MAX_COLS}
                aria-label="Increase columns"
              >
                +
              </button>
            </div>
            <span className="size-times" aria-hidden="true">
              ×
            </span>
            <div className="stepper-group compact">
              <span className="stepper-axis">H</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => updateDimensions(rows - 1, cols)}
                disabled={rows <= MIN_ROWS}
                aria-label="Decrease rows"
              >
                −
              </button>
              <span className="stepper-value">{rows}</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => updateDimensions(rows + 1, cols)}
                disabled={rows >= MAX_ROWS}
                aria-label="Increase rows"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="top-bar-divider" aria-hidden="true" />

        <div className="top-bar-group top-bar-colors">
          <span className="settings-label">
            {selectedTile && selectedTile.shape !== 'empty' ? 'Recolor' : 'Color'}
          </span>
          <div className="studio-swatch-bar" role="group" aria-label="Tile colors">
            {colors.map((color, idx) => {
              const isActive =
                selectedTile && selectedTile.shape !== 'empty'
                  ? selectedTile.colorSlot % colors.length === idx
                  : activeColorSlot === idx;
              return (
                <button
                  key={`${color}-${idx}`}
                  type="button"
                  className={`studio-swatch ${isActive ? 'active' : ''}`}
                  style={{ background: color }}
                  onClick={() => handleSwatchClick(idx)}
                  aria-label={`Color ${idx + 1}`}
                  aria-pressed={isActive}
                />
              );
            })}
          </div>
        </div>

        <div className="top-bar-divider" aria-hidden="true" />

        <div className="top-bar-group top-bar-palette">
          <label className="settings-label" htmlFor="studio-palette-select">
            Palette
          </label>
          <select
            id="studio-palette-select"
            className="studio-palette-select"
            value={paletteId}
            onChange={(e) => onSelectPalette(e.target.value as PaletteId)}
          >
            {PALETTES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Main Zero-Scroll Workspace: Tile Bank (Left) + Canvas (Right) */}
      <main className="studio-workspace">
        <aside className="studio-panel studio-bank-panel">
          <div className="studio-panel-head">
            <span className="settings-label">Tile Bank</span>
            <span className="studio-hint">Drag / click</span>
          </div>
          <div className="tile-bank">
            {BANK_SHAPES.map(({ shape, label }) => {
              const isSelected = brushShape === shape;
              return (
                <button
                  key={shape}
                  type="button"
                  draggable
                  className={`bank-tile ${isSelected ? 'active' : ''}`}
                  title={`${label} — drag onto grid or click to stamp`}
                  onClick={() => setBrushShape(shape)}
                  onDragStart={(e) => {
                    const payload: DragPayload = { source: 'bank', shape };
                    setDragSource(payload);
                    e.dataTransfer.effectAllowed = 'copy';
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify(payload),
                    );
                  }}
                  onDragEnd={() => {
                    setDragSource(null);
                    setDropTarget(null);
                  }}
                >
                  <svg
                    className="tile-shape"
                    viewBox="0 0 100 100"
                    width="38"
                    height="38"
                    aria-hidden="true"
                  >
                    {renderBauhausShape(
                      shape,
                      colors[activeColorSlot % colors.length],
                    )}
                  </svg>
                  <span className="bank-tile-label">{label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="studio-right-column">
          <div className="studio-canvas-column">
            <div className="studio-inspector-bar">
              {selectedCell && selectedTile && selectedTile.shape !== 'empty' ? (
                <div className="studio-inspector">
                  <span className="inspector-badge">
                    {selectedTile.shape} · {selectedTile.rotation}°
                  </span>
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={() =>
                      rotateCell(selectedCell.row, selectedCell.col, -90)
                    }
                    title="Rotate counter-clockwise (Shift+R)"
                  >
                    ↺ −90°
                  </button>
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={() =>
                      rotateCell(selectedCell.row, selectedCell.col, 90)
                    }
                    title="Rotate clockwise (R)"
                  >
                    ↻ +90°
                  </button>
                  <button
                    type="button"
                    className="inspector-btn danger"
                    onClick={() => {
                      clearCell(selectedCell.row, selectedCell.col);
                      setSelectedCell(null);
                    }}
                    title="Remove tile (Delete)"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <span className="studio-hint">
                  Click any placed tile to rotate, recolor, or remove
                </span>
              )}
              <span className="motif-size-badge">
                {cols}×{rows}
              </span>
            </div>

            <div
              className="studio-stage"
              onClick={(e) => {
                if (e.target === e.currentTarget) setSelectedCell(null);
              }}
            >
              <div
                className={`studio-grid ${showGrid ? 'show-grid' : ''}`}
                style={{
                  gridTemplateColumns: `repeat(${cols}, ${tileSize}px)`,
                  gridTemplateRows: `repeat(${rows}, ${tileSize}px)`,
                }}
              >
                {grid.map((row, r) =>
                  row.map((tile, c) => {
                    const key = `${r}-${c}`;
                    const isSelected =
                      selectedCell?.row === r && selectedCell?.col === c;
                    const isOver = dropTarget === key;
                    const isFilled = tile.shape !== 'empty';

                    return (
                      <div
                        key={key}
                        draggable={isFilled}
                        className={`studio-cell ${isSelected ? 'selected' : ''} ${
                          isOver ? 'drag-over' : ''
                        } ${isFilled ? 'filled' : ''}`}
                        style={{ width: tileSize, height: tileSize }}
                        onClick={() => handleCellClick(r, c)}
                        onDoubleClick={() => handleCellDoubleClick(r, c)}
                        onDragStart={(e) => {
                          if (!isFilled) return;
                          const payload: DragPayload = {
                            source: 'cell',
                            row: r,
                            col: c,
                          };
                          setDragSource(payload);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData(
                            'application/json',
                            JSON.stringify(payload),
                          );
                        }}
                        onDragEnd={() => {
                          setDragSource(null);
                          setDropTarget(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect =
                            dragSource?.source === 'cell' ? 'move' : 'copy';
                          if (dropTarget !== key) setDropTarget(key);
                        }}
                        onDragLeave={() => {
                          if (dropTarget === key) setDropTarget(null);
                        }}
                        onDrop={(e) => handleDropOnCell(e, r, c)}
                      >
                        {isFilled && (
                          <svg
                            className="tile-shape"
                            viewBox="0 0 100 100"
                            width={tileSize}
                            height={tileSize}
                            style={{ transform: `rotate(${tile.rotation}deg)` }}
                            aria-hidden="true"
                          >
                            {renderBauhausShape(
                              tile.shape,
                              colors[tile.colorSlot % colors.length],
                            )}
                          </svg>
                        )}
                      </div>
                    );
                  }),
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Subtle Bottom Instructions Footer */}
      <footer className="studio-instructions">
        <span>Drag tiles from the bank onto the grid</span>
        <span aria-hidden="true">·</span>
        <span>Drag placed tiles to swap</span>
        <span aria-hidden="true">·</span>
        <span>Click to select &amp; recolor</span>
        <span aria-hidden="true">·</span>
        <span>
          Double-click or press <kbd className="studio-kbd">R</kbd> to rotate
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <kbd className="studio-kbd">Del</kbd> to remove
        </span>
      </footer>
    </div>
  );
}
