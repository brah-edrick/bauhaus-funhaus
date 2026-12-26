import { useState } from 'react';
import {
  PRIMITIVE_SHAPES,
  renderBauhausShape,
  type ShapeKind,
} from './bauhausShapes';
import { motifUsesAnyShape } from './motifEngine';
import { MOTIFS, type MotifCategory, type MotifDefinition } from './motifs';
import {
  getPaletteById,
  type PaletteId,
  type PaletteVariant,
  type ThemeMode,
} from './palettes';

interface MotifsPageProps {
  mode: ThemeMode;
  variant: PaletteVariant;
  customMotifs: MotifDefinition[];
  hiddenMotifIds: string[];
  bannedShapes: ShapeKind[];
  onSelectPalette: (id: PaletteId) => void;
  onDeleteCustomMotif: (id: string) => void;
  onToggleHideMotif: (id: string) => void;
  onUnhideAllMotifs: () => void;
  onToggleBanShape: (shape: ShapeKind) => void;
  onResetBannedShapes: () => void;
  onNavigateCanvas: () => void;
  onNavigateStudio: (motifId?: string) => void;
}

type FilterOption = 'All' | 'Hidden' | MotifCategory;

const FILTERS: FilterOption[] = [
  'All',
  'Custom',
  'Hidden',
  'Exclusive',
  'Mask',
  'Compact',
  'Architectural',
  'Playful',
  'Grand',
];

const EyeIcon = ({ hidden }: { hidden: boolean }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="square"
    strokeLinejoin="miter"
    aria-hidden="true"
  >
    <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {hidden && <line x1="3" y1="3" x2="21" y2="21" />}
  </svg>
);

const getPreviewTileSize = (rows: number, cols: number) =>
  Math.min(54, Math.floor(270 / Math.max(rows, cols)));

const MotifCard = ({
  motif,
  mode,
  variant,
  showGrid,
  isHidden,
  blockedByBannedShape,
  onSelectPalette,
  onEditInStudio,
  onDeleteCustom,
  onToggleHide,
}: {
  motif: MotifDefinition;
  mode: ThemeMode;
  variant: PaletteVariant;
  showGrid: boolean;
  isHidden: boolean;
  blockedByBannedShape: boolean;
  onSelectPalette: (id: PaletteId) => void;
  onEditInStudio: (id: string) => void;
  onDeleteCustom: (id: string) => void;
  onToggleHide: (id: string) => void;
}) => {
  const [colorOffset, setColorOffset] = useState(0);
  const exclusivePaletteDef = motif.exclusivePalette
    ? getPaletteById(motif.exclusivePalette)
    : null;
  const activeVariant = exclusivePaletteDef
    ? exclusivePaletteDef[mode]
    : variant;
  const colors = activeVariant.colors;
  const tileSize = getPreviewTileSize(motif.rows, motif.cols);

  const cycleColors = () => {
    setColorOffset((prev) => (prev + 1) % colors.length);
  };

  const usesDirectIndices =
    Boolean(motif.exclusivePalette) ||
    Boolean(motif.isCustom) ||
    motif.tiles.some((row) => row.some((tile) => tile.colorSlot >= 4));

  const getSlotColor = (slot: number) => {
    if (usesDirectIndices) {
      return colors[(slot + colorOffset) % colors.length];
    }
    const stride = Math.max(1, Math.floor(colors.length / 4));
    const idx = (colorOffset + slot * stride) % colors.length;
    return colors[idx];
  };

  const isSuppressed = isHidden || blockedByBannedShape;

  return (
    <article className={`motif-card ${isSuppressed ? 'is-hidden' : ''}`}>
      <div className="motif-card-head">
        <div className="motif-card-title-group">
          <span className="motif-number">
            {motif.isCustom ? '★' : String(motif.number).padStart(2, '0')}
          </span>
          <h2 className="motif-name">{motif.name}</h2>
        </div>
        <div className="motif-badges">
          {motif.tileable && (
            <span className="motif-size-badge motif-tileable-badge">
              TILES ×N
            </span>
          )}
          <span className="motif-size-badge">
            {motif.cols}×{motif.rows}
          </span>
          <button
            type="button"
            className={`motif-hide-btn ${isHidden ? 'active' : ''}`}
            onClick={() => onToggleHide(motif.id)}
            aria-label={
              isHidden
                ? `Show ${motif.name} on canvas`
                : `Hide ${motif.name} from canvas`
            }
            aria-pressed={isHidden}
            title={isHidden ? 'Hidden — click to restore' : 'Hide from canvas'}
          >
            <EyeIcon hidden={isHidden} />
          </button>
        </div>
      </div>

      <button
        type="button"
        className="motif-stage"
        style={{ background: activeVariant.canvas }}
        onClick={cycleColors}
        title="Click to cycle palette colors"
      >
        <div
          className={`motif-grid ${showGrid ? 'show-grid' : ''}`}
          style={{
            gridTemplateColumns: `repeat(${motif.cols}, ${tileSize}px)`,
            gridTemplateRows: `repeat(${motif.rows}, ${tileSize}px)`,
          }}
        >
          {motif.tiles.map((row, r) =>
            row.map((tile, c) => (
              <div
                key={`${r}-${c}`}
                className="motif-cell"
                style={{
                  width: tileSize,
                  height: tileSize,
                }}
              >
                {tile.shape !== 'empty' && (
                  <svg
                    className="tile-shape"
                    viewBox="0 0 100 100"
                    width={tileSize}
                    height={tileSize}
                    style={{ transform: `rotate(${tile.rotation}deg)` }}
                    aria-hidden="true"
                  >
                    {renderBauhausShape(tile.shape, getSlotColor(tile.colorSlot))}
                  </svg>
                )}
              </div>
            )),
          )}
        </div>
        {isHidden ? (
          <span className="motif-hidden-pill">HIDDEN</span>
        ) : blockedByBannedShape ? (
          <span className="motif-hidden-pill">BANNED SHAPE</span>
        ) : null}
      </button>

      <div className="motif-card-foot">
        <p className="motif-desc">{motif.description}</p>
        {motif.isCustom ? (
          <div className="motif-custom-actions">
            <button
              type="button"
              className="motif-exclusive-btn"
              onClick={() => onEditInStudio(motif.id)}
              title={`Edit ${motif.name} in Motif Studio`}
            >
              Edit ↗
            </button>
            <button
              type="button"
              className="motif-exclusive-btn motif-delete-btn"
              onClick={() => onDeleteCustom(motif.id)}
              aria-label={`Delete ${motif.name}`}
              title={`Delete ${motif.name}`}
            >
              ×
            </button>
          </div>
        ) : exclusivePaletteDef ? (
          <button
            type="button"
            className="motif-exclusive-btn"
            onClick={() => onSelectPalette(exclusivePaletteDef.id)}
            title={`Switch canvas to ${exclusivePaletteDef.name} theme`}
          >
            {exclusivePaletteDef.name} ★
          </button>
        ) : (
          <span className="motif-category">{motif.category}</span>
        )}
      </div>
    </article>
  );
};

export function MotifsPage({
  mode,
  variant,
  customMotifs,
  hiddenMotifIds,
  bannedShapes,
  onSelectPalette,
  onDeleteCustomMotif,
  onToggleHideMotif,
  onUnhideAllMotifs,
  onToggleBanShape,
  onResetBannedShapes,
  onNavigateCanvas,
  onNavigateStudio,
}: MotifsPageProps) {
  const [showGrid, setShowGrid] = useState(true);
  const [filter, setFilter] = useState<FilterOption>('All');

  const hiddenSet = new Set(hiddenMotifIds);
  const bannedSet = new Set(bannedShapes);
  const allMotifs = [...customMotifs, ...MOTIFS];
  const hiddenCount = allMotifs.filter((m) => hiddenSet.has(m.id)).length;
  const activeCount = allMotifs.filter(
    (m) => !hiddenSet.has(m.id) && !motifUsesAnyShape(m, bannedSet),
  ).length;

  const visibleMotifs =
    filter === 'All'
      ? allMotifs
      : filter === 'Hidden'
        ? allMotifs.filter(
            (m) => hiddenSet.has(m.id) || motifUsesAnyShape(m, bannedSet),
          )
        : allMotifs.filter((motif) => motif.category === filter);

  return (
    <div className="motifs-page">
      <header className="motifs-header">
        <div className="motifs-header-left">
          <div className="studio-nav-row">
            <button
              type="button"
              className="bauhaus-nav-btn"
              onClick={onNavigateCanvas}
            >
              ← Live Canvas
            </button>
            <button
              type="button"
              className="bauhaus-nav-btn active"
              onClick={() => onNavigateStudio()}
            >
              + Motif Studio
            </button>
          </div>
          <div>
            <h1 className="motifs-title">MOTIF CATALOG</h1>
            <p className="motifs-subtitle">
              {activeCount} active of {allMotifs.length} patterns
              {customMotifs.length > 0
                ? ` (${customMotifs.length} saved custom)`
                : ''}
              . Click a primitive below to ban it from the canvas &amp; motifs,
              or use the eye icon to hide individual motifs.
            </p>
          </div>
        </div>

        <div className="studio-header-actions">
          {hiddenCount > 0 && (
            <button
              type="button"
              className="bauhaus-nav-btn"
              onClick={onUnhideAllMotifs}
            >
              Unhide All ({hiddenCount})
            </button>
          )}
          <button
            type="button"
            className={`bauhaus-nav-btn ${showGrid ? 'active' : ''}`}
            onClick={() => setShowGrid((prev) => !prev)}
            aria-pressed={showGrid}
          >
            {showGrid ? 'Hide Gridlines' : 'Show Gridlines'}
          </button>
        </div>
      </header>

      {/* Primitive Ban Strip */}
      <section
        className="primitives-bar"
        aria-label="Allow or ban primitive tile shapes"
      >
        <div className="primitives-bar-head">
          <span className="settings-label">
            Primitives{' '}
            {bannedShapes.length > 0 ? `(${bannedShapes.length} banned)` : ''}
          </span>
          {bannedShapes.length > 0 && (
            <button
              type="button"
              className="primitives-reset-btn"
              onClick={onResetBannedShapes}
            >
              Reset All
            </button>
          )}
        </div>
        <div className="primitives-strip">
          {PRIMITIVE_SHAPES.map(({ shape, label }) => {
            const isBanned = bannedSet.has(shape);
            return (
              <button
                key={shape}
                type="button"
                className={`primitive-chip ${isBanned ? 'banned' : ''}`}
                onClick={() => onToggleBanShape(shape)}
                aria-pressed={isBanned}
                title={
                  isBanned
                    ? `${label} is banned — click to allow`
                    : `Click to ban ${label} from canvas & motifs`
                }
              >
                <span className="primitive-chip-icon">
                  <svg
                    className="tile-shape"
                    viewBox="0 0 100 100"
                    width="22"
                    height="22"
                    aria-hidden="true"
                  >
                    {renderBauhausShape(shape, 'currentColor')}
                  </svg>
                </span>
                <span className="primitive-chip-label">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <nav className="motifs-filters" aria-label="Filter motifs by category">
        {FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            className={`filter-chip ${filter === option ? 'active' : ''}`}
            onClick={() => setFilter(option)}
            aria-pressed={filter === option}
          >
            {option === 'Exclusive'
              ? 'Theme Exclusives'
              : option === 'Custom'
                ? `My Motifs (${customMotifs.length})`
                : option === 'Hidden'
                  ? `Hidden (${allMotifs.length - activeCount})`
                  : option}
          </button>
        ))}
      </nav>

      {visibleMotifs.length === 0 ? (
        <div className="motifs-empty">
          <p>
            {filter === 'Hidden'
              ? 'No hidden or banned motifs.'
              : 'No saved motifs yet.'}
          </p>
          {filter === 'Custom' && (
            <button
              type="button"
              className="bauhaus-nav-btn active"
              onClick={() => onNavigateStudio()}
            >
              Create one in Motif Studio →
            </button>
          )}
        </div>
      ) : (
        <main className="motifs-grid">
          {visibleMotifs.map((motif) => (
            <MotifCard
              key={motif.id}
              motif={motif}
              mode={mode}
              variant={variant}
              showGrid={showGrid}
              isHidden={hiddenSet.has(motif.id)}
              blockedByBannedShape={motifUsesAnyShape(motif, bannedSet)}
              onSelectPalette={onSelectPalette}
              onEditInStudio={(id) => onNavigateStudio(id)}
              onDeleteCustom={onDeleteCustomMotif}
              onToggleHide={onToggleHideMotif}
            />
          ))}
        </main>
      )}
    </div>
  );
}
