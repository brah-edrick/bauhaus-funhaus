import type { ReactNode } from 'react';

export type ShapeKind =
  | 'empty'
  | 'square'
  | 'circle'
  | 'ring'
  | 'quarter'
  | 'half'
  | 'triangle'
  | 'arch'
  | 'petal'
  | 'drop'
  | 'corner'
  | 'pill'
  | 'diamond'
  | 'dots4'
  | 'hourglass';

export type Side = 'top' | 'right' | 'bottom' | 'left';
type Rotation = 0 | 90 | 180 | 270;

export interface TileSpec {
  shape: ShapeKind;
  rotation: Rotation;
  colorIndex: number;
  rotateAxis: 'rotateX' | 'rotateY';
}

export const PRIMITIVE_SHAPES: Array<{ shape: ShapeKind; label: string }> = [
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

const SHAPE_WEIGHTS: Array<{ shape: ShapeKind; weight: number }> = [
  { shape: 'empty', weight: 2.2 },
  { shape: 'square', weight: 1.8 },
  { shape: 'circle', weight: 1.8 },
  { shape: 'ring', weight: 1.4 },
  { shape: 'quarter', weight: 2.2 },
  { shape: 'half', weight: 1.9 },
  { shape: 'triangle', weight: 2.0 },
  { shape: 'arch', weight: 2.0 },
  { shape: 'petal', weight: 1.6 },
  { shape: 'drop', weight: 1.7 },
  { shape: 'corner', weight: 1.7 },
  { shape: 'pill', weight: 1.3 },
  { shape: 'diamond', weight: 1.3 },
  { shape: 'dots4', weight: 1.1 },
  { shape: 'hourglass', weight: 1.1 },
];

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];
const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];

const rotateSide = (side: Side, rotation: Rotation): Side => {
  const idx = SIDES.indexOf(side);
  return SIDES[(idx + rotation / 90) % 4];
};

const getFullEdges = (shape: ShapeKind, rotation: Rotation): Side[] => {
  switch (shape) {
    case 'square':
      return ['top', 'right', 'bottom', 'left'];
    case 'quarter':
    case 'triangle':
      return [rotateSide('top', rotation), rotateSide('right', rotation)];
    case 'corner':
      return [rotateSide('right', rotation), rotateSide('bottom', rotation)];
    case 'half':
      return [rotateSide('bottom', rotation)];
    default:
      return [];
  }
};

const hasFullEdge = (spec: TileSpec, side: Side): boolean =>
  getFullEdges(spec.shape, spec.rotation).includes(side);

/**
 * The two sides where `arch`'s sharp rectangular ends meet the tile boundary.
 * Anchoring both sides to full-edged neighbors keeps the arch from feeling
 * like it is floating in space.
 */
const getArchAnchorSides = (rotation: Rotation): readonly [Side, Side] => [
  rotateSide('bottom', rotation),
  rotateSide('right', rotation),
];

const AWKWARD_PAIRS: ReadonlyArray<readonly [ShapeKind, ShapeKind]> = [
  ['circle', 'arch'],
  ['circle', 'half'],
  ['ring', 'arch'],
  ['ring', 'half'],
  ['circle', 'ring'],
  ['arch', 'pill'],
  ['dots4', 'ring'],
  ['hourglass', 'diamond'],
  // Outlawed Motif #5: semicircle paired with a square
  ['half', 'square'],
  // Outlawed Motif #8: adjacent right triangles (chevron / zig-zag clusters)
  ['triangle', 'triangle'],
  // Avoid sharp tip-to-straight-edge slivers with the pointed petal
  ['petal', 'quarter'],
  ['petal', 'half'],
  ['petal', 'arch'],
  ['petal', 'square'],
  ['petal', 'triangle'],
];

const isAwkwardPair = (a: ShapeKind, b: ShapeKind): boolean =>
  AWKWARD_PAIRS.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

const pickWeighted = (
  items: ReadonlyArray<{ shape: ShapeKind; weight: number }>,
): ShapeKind => {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.shape;
  }
  return items[items.length - 1].shape;
};

const getRandomAxis = (): 'rotateX' | 'rotateY' =>
  Math.random() < 0.5 ? 'rotateY' : 'rotateX';

const getValidRotationsForShape = (
  shape: ShapeKind,
  neighborMap: Partial<Record<Side, TileSpec>>,
  requiredFullEdges: Side[],
): Rotation[] => {
  let rotations: Rotation[];
  if (shape === 'petal' || shape === 'pill' || shape === 'hourglass') {
    rotations = [0, 90];
  } else if (
    shape === 'empty' ||
    shape === 'square' ||
    shape === 'circle' ||
    shape === 'ring' ||
    shape === 'diamond' ||
    shape === 'dots4'
  ) {
    rotations = [0];
  } else {
    rotations = [...ROTATIONS];
  }

  // Outlawed Motif #1: never weld two adjacent quarter circles along their
  // shared flat edge (prevents 2×2 sunburst orbs and twin-quarter domes)
  if (shape === 'quarter') {
    rotations = rotations.filter((rot) => {
      const full = getFullEdges('quarter', rot);
      return SIDES.every((side) => {
        if (!full.includes(side)) return true;
        const neighbor = neighborMap[side];
        if (!neighbor || neighbor.shape !== 'quarter') return true;
        const opp: Side = SIDES[(SIDES.indexOf(side) + 2) % 4];
        return !hasFullEdge(neighbor, opp);
      });
    });
  }

  // If this shape is an arch, require BOTH sharp ends to touch a full-sided neighbor
  if (shape === 'arch') {
    rotations = rotations.filter((rot) => {
      const [s1, s2] = getArchAnchorSides(rot);
      const n1 = neighborMap[s1];
      const n2 = neighborMap[s2];
      const opp1: Side = SIDES[(SIDES.indexOf(s1) + 2) % 4];
      const opp2: Side = SIDES[(SIDES.indexOf(s2) + 2) % 4];
      return Boolean(n1 && hasFullEdge(n1, opp1) && n2 && hasFullEdge(n2, opp2));
    });
  }

  // If any adjacent tile is an arch relying on us as an anchor, keep a full edge on that side
  if (requiredFullEdges.length > 0) {
    rotations = rotations.filter((rot) => {
      const full = getFullEdges(shape, rot);
      return requiredFullEdges.every((side) => full.includes(side));
    });
  }

  return rotations;
};

const getRequiredFullEdgesForNeighbors = (
  neighborMap: Partial<Record<Side, TileSpec>>,
): Side[] => {
  const required: Side[] = [];
  for (const side of SIDES) {
    const neighbor = neighborMap[side];
    if (neighbor?.shape === 'arch') {
      const opposite: Side = SIDES[(SIDES.indexOf(side) + 2) % 4];
      const [a1, a2] = getArchAnchorSides(neighbor.rotation);
      if (a1 === opposite || a2 === opposite) {
        required.push(side);
      }
    }
  }
  return required;
};

const chooseCandidate = (
  neighborMap: Partial<Record<Side, TileSpec>>,
  excludeShape?: ShapeKind,
  bannedShapes?: ReadonlySet<ShapeKind>,
): { shape: ShapeKind; rotation: Rotation } => {
  const neighborShapes = Object.values(neighborMap)
    .filter((n): n is TileSpec => Boolean(n))
    .map((n) => n.shape);
  const requiredFullEdges = getRequiredFullEdgesForNeighbors(neighborMap);

  const buildPool = (allowExcluded: boolean, ignoreAwkward = false) => {
    const results: Array<{
      shape: ShapeKind;
      weight: number;
      rotations: Rotation[];
    }> = [];
    for (const item of SHAPE_WEIGHTS) {
      if (bannedShapes?.has(item.shape)) continue;
      if (!allowExcluded && item.shape === excludeShape) continue;
      if (
        !ignoreAwkward &&
        neighborShapes.some((n) => isAwkwardPair(item.shape, n))
      ) {
        continue;
      }
      const rotations = getValidRotationsForShape(
        item.shape,
        neighborMap,
        requiredFullEdges,
      );
      if (rotations.length > 0) {
        results.push({ shape: item.shape, weight: item.weight, rotations });
      }
    }
    return results;
  };

  let pool = buildPool(false, false);
  if (pool.length === 0) pool = buildPool(true, false);
  if (pool.length === 0) pool = buildPool(true, true);
  if (pool.length === 0) {
    return {
      shape: bannedShapes?.has('square') ? 'empty' : 'square',
      rotation: 0,
    };
  }

  const chosenShape = pickWeighted(pool);
  const chosenEntry = pool.find((p) => p.shape === chosenShape) ?? pool[0];
  const rotation =
    chosenEntry.rotations[
      Math.floor(Math.random() * chosenEntry.rotations.length)
    ];

  return { shape: chosenShape, rotation };
};

export function generateCoherentGrid(
  rows: number,
  cols: number,
  colorCount: number,
  bannedShapes: ShapeKind[] = [],
): TileSpec[][] {
  const bannedSet = bannedShapes.length > 0 ? new Set(bannedShapes) : undefined;
  const grid: TileSpec[][] = [];

  for (let r = 0; r < rows; r += 1) {
    const row: TileSpec[] = [];
    for (let c = 0; c < cols; c += 1) {
      const neighborMap: Partial<Record<Side, TileSpec>> = {};
      if (r > 0) neighborMap.top = grid[r - 1][c];
      if (c > 0) neighborMap.left = row[c - 1];

      const { shape, rotation } = chooseCandidate(
        neighborMap,
        undefined,
        bannedSet,
      );
      row.push({
        shape,
        rotation,
        colorIndex: Math.floor(Math.random() * colorCount),
        rotateAxis: getRandomAxis(),
      });
    }
    grid.push(row);
  }

  return grid;
}

export function pickMatchingReplacement(
  grid: TileSpec[][],
  r: number,
  c: number,
  colorCount: number,
  bannedShapes: ShapeKind[] = [],
): TileSpec {
  const bannedSet = bannedShapes.length > 0 ? new Set(bannedShapes) : undefined;
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const current = grid[r][c];

  const neighborMap: Partial<Record<Side, TileSpec>> = {};
  if (r > 0) neighborMap.top = grid[r - 1][c];
  if (c + 1 < cols) neighborMap.right = grid[r][c + 1];
  if (r + 1 < rows) neighborMap.bottom = grid[r + 1][c];
  if (c > 0) neighborMap.left = grid[r][c - 1];

  const { shape, rotation } = chooseCandidate(
    neighborMap,
    current.shape,
    bannedSet,
  );
  let colorIndex = Math.floor(Math.random() * colorCount);
  if (colorCount > 1 && colorIndex === current.colorIndex) {
    colorIndex =
      (colorIndex + 1 + Math.floor(Math.random() * (colorCount - 1))) % colorCount;
  }

  return {
    shape,
    rotation,
    colorIndex,
    rotateAxis: getRandomAxis(),
  };
}

export function renderBauhausShape(shape: ShapeKind, color: string): ReactNode {
  switch (shape) {
    case 'empty':
      return null;
    case 'square':
      return <rect x="0" y="0" width="100" height="100" fill={color} />;
    case 'circle':
      return <circle cx="50" cy="50" r="50" fill={color} />;
    case 'ring':
      return (
        <path
          d="M50 0a50 50 0 1 0 0 100a50 50 0 1 0 0-100Zm0 26a24 24 0 1 1 0 48a24 24 0 1 1 0-48Z"
          fill={color}
          fillRule="evenodd"
        />
      );
    case 'quarter':
      return <path d="M0 0h100v100A100 100 0 0 1 0 0Z" fill={color} />;
    case 'half':
      return <path d="M0 100A50 50 0 0 1 100 100Z" fill={color} />;
    case 'triangle':
      return <polygon points="0,0 100,0 100,100" fill={color} />;
    case 'arch':
      return (
        <path
          d="M0 100A100 100 0 0 1 100 0v50A50 50 0 0 0 50 100Z"
          fill={color}
        />
      );
    case 'petal':
      // Sleek sharp-pointed leaf (equivalent to border-radius: 0 100% 0 100%)
      return (
        <path
          d="M0 0A100 100 0 0 1 100 100A100 100 0 0 1 0 0Z"
          fill={color}
        />
      );
    case 'drop':
      // Plump Bauhaus teardrop: sharp top-left corner + three 50px rounded corners
      return <path d="M0 0H50A50 50 0 1 1 0 50Z" fill={color} />;
    case 'corner':
      // Stepped L-block: 100×100 square with top-left 50×50 corner notched out
      return <path d="M50 0H100V100H0V50H50Z" fill={color} />;
    case 'pill':
      return <rect x="0" y="25" width="100" height="50" rx="25" fill={color} />;
    case 'diamond':
      return <polygon points="50,0 100,50 50,100 0,50" fill={color} />;
    case 'dots4':
      return (
        <>
          <circle cx="25" cy="25" r="18" fill={color} />
          <circle cx="75" cy="25" r="18" fill={color} />
          <circle cx="25" cy="75" r="18" fill={color} />
          <circle cx="75" cy="75" r="18" fill={color} />
        </>
      );
    case 'hourglass':
      return (
        <>
          <polygon points="0,0 100,0 50,50" fill={color} />
          <polygon points="0,100 100,100 50,50" fill={color} />
        </>
      );
  }
}
