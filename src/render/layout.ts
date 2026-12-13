export type SizeId = '3x4' | '1x1' | '9x16';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Anchor {
  x: number;
  y: number;
}

/** 一种比例的版式：各区域的矩形和基线位置。坐标是画布像素。 */
export interface Layout {
  id: SizeId;
  w: number;
  h: number;
  date: Anchor;
  title: Anchor;
  route: Rect;
  primary: { x: number; labelY: number; numY: number };
  divider: { x0: number; x1: number; y: number };
  secondary: { x: number; labelY: number; numY: number }[];
  note: { x: number; y: number; lh: number; maxW: number; maxLines: number };
  sign: { right: number; y: number };
  seal: Anchor;
  stamp: Anchor;
  tape: Anchor;
  /** 主题的基准字号（3:4）乘以它 */
  fontScale: { title: number; label: number; primary: number; secondary: number; note: number };
  /** 数据列的可用宽度（主数据、次数据） */
  statWidth: { primary: number; secondary: number };
}

const TITLE_X = 80;
const MARGIN = 84;

function footer(y: number): Pick<Layout, 'primary' | 'secondary' | 'divider' | 'statWidth'> {
  const labelY = y + 40;
  const numY = y + 111;
  return {
    primary: { x: MARGIN, labelY, numY },
    secondary: [365, 585, 805].map((x) => ({ x, labelY, numY })),
    divider: { x0: MARGIN, x1: 1080 - MARGIN, y },
    statWidth: { primary: 256, secondary: 191 },
  };
}

export const LAYOUTS: Record<SizeId, Layout> = {
  '3x4': {
    id: '3x4',
    w: 1080,
    h: 1440,
    date: { x: MARGIN, y: 134 },
    title: { x: TITLE_X, y: 250 },
    route: { x: MARGIN, y: 450, w: 912, h: 540 },
    ...footer(1132),
    note: { x: MARGIN, y: 1316, lh: 60, maxW: 760, maxLines: 2 },
    sign: { right: 1080 - MARGIN, y: 1384 },
    seal: { x: 962, y: 1356 },
    stamp: { x: 866, y: 158 },
    tape: { x: 540, y: 36 },
    fontScale: { title: 1, label: 1, primary: 0.58, secondary: 0.76, note: 1 },
  },
  '9x16': {
    id: '9x16',
    w: 1080,
    h: 1920,
    date: { x: MARGIN, y: 150 },
    title: { x: TITLE_X, y: 290 },
    route: { x: MARGIN, y: 580, w: 912, h: 760 },
    ...footer(1582),
    note: { x: MARGIN, y: 1680, lh: 64, maxW: 760, maxLines: 2 },
    sign: { right: 1080 - MARGIN, y: 1840 },
    seal: { x: 962, y: 1812 },
    stamp: { x: 866, y: 174 },
    tape: { x: 540, y: 36 },
    fontScale: { title: 1, label: 1, primary: 0.58, secondary: 0.76, note: 1 },
  },
  '1x1': {
    id: '1x1',
    w: 1080,
    h: 1080,
    date: { x: MARGIN, y: 110 },
    title: { x: TITLE_X, y: 206 },
    route: { x: 272, y: 282, w: 536, h: 516 },
    ...footer(822),
    note: { x: MARGIN, y: 981, lh: 44, maxW: 700, maxLines: 2 },
    sign: { right: 1080 - MARGIN, y: 1022 },
    seal: { x: 962, y: 997 },
    stamp: { x: 866, y: 132 },
    tape: { x: 540, y: 36 },
    fontScale: { title: 0.85, label: 0.9, primary: 0.51, secondary: 0.7, note: 0.82 },
  },
};
