import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { PALETTES, type PaletteId, type ThemeMode } from './palettes';
import type { TileSizeOption } from './storage';

interface SettingsCogProps {
  mode: ThemeMode;
  onModeChange: (mode: ThemeMode) => void;
  paletteId: PaletteId;
  onPaletteChange: (id: PaletteId) => void;
  tileSize: TileSizeOption;
  onTileSizeChange: (size: TileSizeOption) => void;
  onShuffle: () => void;
  view: 'canvas' | 'motifs' | 'studio';
  showMotifsCatalog?: boolean;
  onNavigate?: (view: 'canvas' | 'motifs' | 'studio') => void;
}

const TILE_SIZE_OPTIONS: Array<{ id: TileSizeOption; label: string }> = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Med' },
  { id: 'lg', label: 'Large' },
];

/**
 * Pure geometric Bauhaus dial/cog:
 * cardinal rectangular bars, crisp ring, and an accent core circle.
 */
const BauhausCogIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    {/* Cardinal geometric bars */}
    <rect x="10.5" y="1.5" width="3" height="4" fill="currentColor" />
    <rect x="10.5" y="18.5" width="3" height="4" fill="currentColor" />
    <rect x="1.5" y="10.5" width="4" height="3" fill="currentColor" />
    <rect x="18.5" y="10.5" width="4" height="3" fill="currentColor" />
    {/* Diagonal architectural notches */}
    <rect
      x="4.1"
      y="4.1"
      width="3"
      height="3"
      transform="rotate(45 5.6 5.6)"
      fill="currentColor"
    />
    <rect
      x="16.9"
      y="4.1"
      width="3"
      height="3"
      transform="rotate(45 18.4 5.6)"
      fill="currentColor"
    />
    <rect
      x="4.1"
      y="16.9"
      width="3"
      height="3"
      transform="rotate(45 5.6 18.4)"
      fill="currentColor"
    />
    <rect
      x="16.9"
      y="16.9"
      width="3"
      height="3"
      transform="rotate(45 18.4 18.4)"
      fill="currentColor"
    />
    {/* Crisp ring + Bauhaus accent core */}
    <circle
      cx="12"
      cy="12"
      r="6.25"
      stroke="currentColor"
      strokeWidth="2.4"
      fill="none"
    />
    <circle cx="12" cy="12" r="2.6" fill="var(--ui-accent)" />
  </svg>
);

const BauhausSunIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="3.5" fill="currentColor" />
    <rect x="7.25" y="0.5" width="1.5" height="2.5" fill="currentColor" />
    <rect x="7.25" y="13" width="1.5" height="2.5" fill="currentColor" />
    <rect x="0.5" y="7.25" width="2.5" height="1.5" fill="currentColor" />
    <rect x="13" y="7.25" width="2.5" height="1.5" fill="currentColor" />
  </svg>
);

const BauhausMoonIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M11.8 10.6A5.5 5.5 0 0 1 5.4 4.2a5.5 5.5 0 1 0 6.4 6.4Z"
      fill="currentColor"
    />
  </svg>
);

const BauhausShuffleIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="6" height="6" fill="currentColor" />
    <circle cx="12" cy="4" r="3" fill="var(--ui-accent)" />
    <polygon points="1,15 7,15 4,9" fill="currentColor" />
    <rect x="9" y="9" width="6" height="6" fill="currentColor" />
  </svg>
);

export function SettingsCog({
  mode,
  onModeChange,
  paletteId,
  onPaletteChange,
  tileSize,
  onTileSizeChange,
  onShuffle,
  view,
  showMotifsCatalog = false,
  onNavigate,
}: SettingsCogProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="settings-anchor">
      <AnimatePresence>
        {open && (
          <motion.div
            className="settings-panel"
            role="dialog"
            aria-label="Theme and palette settings"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <div className="panel-header">
              <span className="panel-title">BAUHAUS</span>
              <span className="panel-triad" aria-hidden="true">
                <span className="triad-circle" />
                <span className="triad-square" />
                <span className="triad-triangle" />
              </span>
            </div>

            <div className="settings-section">
              <span className="settings-label">Mode</span>
              <div className="mode-toggle" role="group" aria-label="Color mode">
                <button
                  type="button"
                  className={`mode-btn ${mode === 'light' ? 'active' : ''}`}
                  onClick={() => onModeChange('light')}
                  aria-pressed={mode === 'light'}
                >
                  <BauhausSunIcon />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  className={`mode-btn ${mode === 'dark' ? 'active' : ''}`}
                  onClick={() => onModeChange('dark')}
                  aria-pressed={mode === 'dark'}
                >
                  <BauhausMoonIcon />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="settings-section">
              <span className="settings-label">Tile Size</span>
              <div
                className="mode-toggle size-toggle"
                role="group"
                aria-label="Tile size"
              >
                {TILE_SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`mode-btn ${tileSize === opt.id ? 'active' : ''}`}
                    onClick={() => onTileSizeChange(opt.id)}
                    aria-pressed={tileSize === opt.id}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-section">
              <span className="settings-label">Palette</span>
              <div className="palette-list">
                {PALETTES.map((palette) => {
                  const variant = palette[mode];
                  const isSelected = palette.id === paletteId;
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      className={`palette-item ${isSelected ? 'active' : ''}`}
                      onClick={() => onPaletteChange(palette.id)}
                      aria-pressed={isSelected}
                    >
                      <span className="palette-name">{palette.name}</span>
                      <span className="palette-swatches" aria-hidden="true">
                        <span
                          className="swatch swatch-bg"
                          style={{ background: variant.canvas }}
                        />
                        {variant.colors.slice(0, 4).map((color) => (
                          <span
                            key={color}
                            className="swatch"
                            style={{ background: color }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="panel-actions">
              {view === 'canvas' && (
                <button
                  type="button"
                  className="shuffle-btn"
                  onClick={onShuffle}
                >
                  <BauhausShuffleIcon />
                  <span>Shuffle Grid</span>
                </button>
              )}
              {onNavigate && (
                <>
                  {view !== 'canvas' && (
                    <button
                      type="button"
                      className="shuffle-btn"
                      onClick={() => {
                        onNavigate('canvas');
                        setOpen(false);
                      }}
                    >
                      <span>← Live Canvas</span>
                    </button>
                  )}
                  {showMotifsCatalog && view !== 'motifs' && (
                    <button
                      type="button"
                      className="shuffle-btn"
                      onClick={() => {
                        onNavigate('motifs');
                        setOpen(false);
                      }}
                    >
                      <span>Motif Catalog →</span>
                    </button>
                  )}
                  {view !== 'studio' && (
                    <button
                      type="button"
                      className="shuffle-btn"
                      onClick={() => {
                        onNavigate('studio');
                        setOpen(false);
                      }}
                    >
                      <span>Motif Studio →</span>
                    </button>
                  )}
                </>
              )}
            </div>
            <div className="panel-footer">
              <a
                className="portfolio-link"
                href="https://brah.work"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>brah.work</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`cog-btn ${open ? 'open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close palette settings' : 'Open palette settings'}
        aria-expanded={open}
        whileTap={{ x: 2, y: 2 }}
      >
        <motion.span
          className="cog-icon"
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <BauhausCogIcon />
        </motion.span>
      </motion.button>
    </div>
  );
}
