import { ParseError } from '../core/errors';
import type { RoutePath } from '../core/route';
import type { CardData } from './cardData';
import type { ImageSource } from './draw';
import { JOURNAL } from './journal';
import { drawJournal } from './themes/journal';
import { LAYOUTS, type SizeId } from './layout';
import type { PlaceLabels } from './placeLabels';
import { fitRoute } from './routeFit';
import { hasIllustrations, type ThemeDraw, type ThemeId } from './theme';
import { drawMagazine, drawGold, drawTerrain, printLayout } from './themes/prints';
import { drawFilm } from './themes/film';
import { drawGrape } from './themes/grape';
import { drawPaper } from './themes/paper';

export const THEMES: { id: ThemeId; name: string; hidden?: boolean }[] = [
  { id: 'paper-journal', name: '旅行手账' },
  { id: 'paper', name: '纸感便签' },
  { id: 'magazine', name: '极简杂志' },
  { id: 'gold', name: '黑金典藏' },
  { id: 'terrain', name: '山野地形' },
  { id: 'film', name: '胶片海报', hidden: true },
  { id: 'grape', name: '青紫地图', hidden: true },
];

const DRAWERS: Record<ThemeId, ThemeDraw> = {
  paper: drawPaper, 'paper-journal': drawJournal, film: drawFilm, grape: drawGrape,
  magazine: drawMagazine, gold: drawGold, terrain: drawTerrain,
};

export interface CardInput {
  theme: ThemeId;
  size: SizeId;
  data: CardData;
  route: RoutePath;
  places: PlaceLabels;
  background: ImageSource | null;
  illustration?: HTMLCanvasElement | HTMLImageElement | null;
}

/** 把卡片画到 ctx 上。画布尺寸应为 LAYOUTS[size] 的 w × h。 */
export function renderCard(ctx: CanvasRenderingContext2D, input: CardInput): void {
  const { theme } = input;
  const illustrated = hasIllustrations(theme);
  const layout = theme === 'paper-journal' ? {
    ...LAYOUTS['3x4'], route: JOURNAL.route, divider: { ...LAYOUTS['3x4'].divider, y: JOURNAL.divider },
  }
    : illustrated ? printLayout(theme, LAYOUTS[input.size]) : LAYOUTS[input.size];
  const { places } = input;
  // 起点、终点即使没有地名也要传：两个标记是无条件画的
  const points = [input.route.first, input.route.last, ...places.waypoints.map((wp) => wp.at)];
  const route = fitRoute(input.route, layout.route, points, !illustrated);
  if (illustrated && !route.segments.length) throw new ParseError('no-track');
  ctx.save();
  ctx.clearRect(0, 0, layout.w, layout.h);
  DRAWERS[input.theme](ctx, { layout, data: input.data, route, places, background: input.background, illustration: input.illustration });
  ctx.restore();
}
