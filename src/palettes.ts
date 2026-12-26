export type ThemeMode = 'light' | 'dark';

export type PaletteId =
  | 'classic'
  | 'desert'
  | 'nordic'
  | 'pop'
  | 'kandinsky'
  | 'mono'
  | 'matcha';

export interface PaletteVariant {
  canvas: string;
  tileBg: string;
  colors: string[];
  uiSurface: string;
  uiBorder: string;
  uiText: string;
  uiMuted: string;
  uiAccent: string;
  uiHover: string;
}

export interface PaletteDefinition {
  id: PaletteId;
  name: string;
  light: PaletteVariant;
  dark: PaletteVariant;
}

export const PALETTES: PaletteDefinition[] = [
  {
    id: 'classic',
    name: 'Classic',
    light: {
      canvas: '#ECE4DB',
      tileBg: '#ECE4DB',
      colors: [
        '#F20505',
        '#D90416',
        '#F2B705',
        '#F2CB05',
        '#022859',
        '#1E6FD9',
        '#028C68',
        '#02A486',
      ],
      uiSurface: '#F5EFE7',
      uiBorder: '#1B1917',
      uiText: '#1B1917',
      uiMuted: 'rgba(27, 25, 23, 0.62)',
      uiAccent: '#F20505',
      uiHover: 'rgba(27, 25, 23, 0.08)',
    },
    dark: {
      canvas: '#161513',
      tileBg: '#161513',
      colors: [
        '#FF3B30',
        '#E63946',
        '#F5C428',
        '#FFD447',
        '#2D6CDF',
        '#4D96FF',
        '#0FA97F',
        '#2BC49D',
      ],
      uiSurface: '#1F1D1A',
      uiBorder: '#F3ECE4',
      uiText: '#F3ECE4',
      uiMuted: 'rgba(243, 236, 228, 0.64)',
      uiAccent: '#FF3B30',
      uiHover: 'rgba(243, 236, 228, 0.1)',
    },
  },
  {
    id: 'desert',
    name: 'Desert',
    light: {
      canvas: '#F4EDE4',
      tileBg: '#F4EDE4',
      colors: [
        '#C8553D',
        '#E07A5F',
        '#D9A05B',
        '#F2CC8F',
        '#3D405B',
        '#5F7161',
        '#81B29A',
        '#B56576',
      ],
      uiSurface: '#FAF5EE',
      uiBorder: '#2F2620',
      uiText: '#2F2620',
      uiMuted: 'rgba(47, 38, 32, 0.62)',
      uiAccent: '#C8553D',
      uiHover: 'rgba(47, 38, 32, 0.08)',
    },
    dark: {
      canvas: '#1A1614',
      tileBg: '#1A1614',
      colors: [
        '#E06D53',
        '#F08C70',
        '#E6B36D',
        '#F7D79C',
        '#6B729E',
        '#7FA085',
        '#96C9B0',
        '#D47F92',
      ],
      uiSurface: '#241F1C',
      uiBorder: '#F4EDE4',
      uiText: '#F4EDE4',
      uiMuted: 'rgba(244, 237, 228, 0.62)',
      uiAccent: '#E06D53',
      uiHover: 'rgba(244, 237, 228, 0.1)',
    },
  },
  {
    id: 'nordic',
    name: 'Nordic',
    light: {
      canvas: '#EEF2F5',
      tileBg: '#EEF2F5',
      colors: [
        '#2B4162',
        '#385F71',
        '#5C80BC',
        '#84A9C0',
        '#D1603D',
        '#E88D67',
        '#4A7C59',
        '#6B9080',
      ],
      uiSurface: '#F7FAFC',
      uiBorder: '#1C2A38',
      uiText: '#1C2A38',
      uiMuted: 'rgba(28, 42, 56, 0.62)',
      uiAccent: '#D1603D',
      uiHover: 'rgba(28, 42, 56, 0.08)',
    },
    dark: {
      canvas: '#0F1419',
      tileBg: '#0F1419',
      colors: [
        '#5A7FB5',
        '#5B94AD',
        '#7CA0DE',
        '#A3C6DA',
        '#E57A58',
        '#F2A383',
        '#6EA67E',
        '#8AB5A3',
      ],
      uiSurface: '#171E26',
      uiBorder: '#E9F0F5',
      uiText: '#E9F0F5',
      uiMuted: 'rgba(233, 240, 245, 0.64)',
      uiAccent: '#E57A58',
      uiHover: 'rgba(233, 240, 245, 0.1)',
    },
  },
  {
    id: 'pop',
    name: 'Acid Pop',
    light: {
      canvas: '#F5F5F0',
      tileBg: '#F5F5F0',
      colors: [
        '#FF2E63',
        '#FF6B35',
        '#FFD60A',
        '#00B4D8',
        '#3A0CA3',
        '#7209B7',
        '#06D6A0',
        '#118AB2',
      ],
      uiSurface: '#FCFCF9',
      uiBorder: '#121218',
      uiText: '#121218',
      uiMuted: 'rgba(18, 18, 24, 0.62)',
      uiAccent: '#FF2E63',
      uiHover: 'rgba(18, 18, 24, 0.08)',
    },
    dark: {
      canvas: '#0E0E12',
      tileBg: '#0E0E12',
      colors: [
        '#FF477E',
        '#FF8552',
        '#FFE033',
        '#00CCF5',
        '#6C3CE9',
        '#9D4EDD',
        '#22F0B6',
        '#28A9D4',
      ],
      uiSurface: '#18181F',
      uiBorder: '#F5F5F0',
      uiText: '#F5F5F0',
      uiMuted: 'rgba(245, 245, 240, 0.64)',
      uiAccent: '#FF477E',
      uiHover: 'rgba(245, 245, 240, 0.1)',
    },
  },
  {
    id: 'kandinsky',
    name: 'Kandinsky',
    light: {
      canvas: '#F3ECE0',
      tileBg: '#F3ECE0',
      colors: [
        '#C93B2B',
        '#E29D28',
        '#1D4E89',
        '#2B7A78',
        '#5E2B5C',
        '#D96B27',
        '#24305E',
        '#8F2D56',
      ],
      uiSurface: '#FAF5EB',
      uiBorder: '#1E1A18',
      uiText: '#1E1A18',
      uiMuted: 'rgba(30, 26, 24, 0.62)',
      uiAccent: '#C93B2B',
      uiHover: 'rgba(30, 26, 24, 0.08)',
    },
    dark: {
      canvas: '#141318',
      tileBg: '#141318',
      colors: [
        '#E85545',
        '#F2B644',
        '#437EC4',
        '#3FA8A4',
        '#9B5498',
        '#F08742',
        '#5B6EB5',
        '#C95484',
      ],
      uiSurface: '#1E1C24',
      uiBorder: '#F3ECE0',
      uiText: '#F3ECE0',
      uiMuted: 'rgba(243, 236, 224, 0.64)',
      uiAccent: '#F2B644',
      uiHover: 'rgba(243, 236, 224, 0.1)',
    },
  },
  {
    id: 'mono',
    name: 'Dessau Ink',
    light: {
      canvas: '#F2F0EB',
      tileBg: '#F2F0EB',
      colors: [
        '#181818',
        '#363636',
        '#5C5C5C',
        '#87847E',
        '#B3AEA6',
        '#E03124',
        '#242424',
        '#6E6B66',
      ],
      uiSurface: '#FAF9F5',
      uiBorder: '#181818',
      uiText: '#181818',
      uiMuted: 'rgba(24, 24, 24, 0.6)',
      uiAccent: '#E03124',
      uiHover: 'rgba(24, 24, 24, 0.08)',
    },
    dark: {
      canvas: '#111111',
      tileBg: '#111111',
      colors: [
        '#F2F0EB',
        '#CFCBC4',
        '#A39F98',
        '#75726C',
        '#4D4B47',
        '#FF453A',
        '#E0DDD7',
        '#8C8982',
      ],
      uiSurface: '#1B1B1B',
      uiBorder: '#F2F0EB',
      uiText: '#F2F0EB',
      uiMuted: 'rgba(242, 240, 235, 0.62)',
      uiAccent: '#FF453A',
      uiHover: 'rgba(242, 240, 235, 0.1)',
    },
  },
  {
    id: 'matcha',
    name: 'Matcha',
    light: {
      canvas: '#F2F0E4',
      tileBg: '#F2F0E4',
      colors: [
        '#3B6E4C',
        '#6B995C',
        '#A4C072',
        '#E6C24C',
        '#D46F4D',
        '#244034',
        '#C78E78',
        '#5A7D7C',
      ],
      uiSurface: '#F9F8F0',
      uiBorder: '#1E2D24',
      uiText: '#1E2D24',
      uiMuted: 'rgba(30, 45, 36, 0.62)',
      uiAccent: '#D46F4D',
      uiHover: 'rgba(30, 45, 36, 0.08)',
    },
    dark: {
      canvas: '#121814',
      tileBg: '#121814',
      colors: [
        '#599C70',
        '#89BA79',
        '#BBD68A',
        '#F2D263',
        '#EB8460',
        '#3E6B58',
        '#DEA690',
        '#79A6A4',
      ],
      uiSurface: '#1A231D',
      uiBorder: '#EFF2E6',
      uiText: '#EFF2E6',
      uiMuted: 'rgba(239, 242, 230, 0.64)',
      uiAccent: '#F2D263',
      uiHover: 'rgba(239, 242, 230, 0.1)',
    },
  },
];

export function getPaletteById(id: PaletteId): PaletteDefinition {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
