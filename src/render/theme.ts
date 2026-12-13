import type { CardData } from './cardData';
import type { ImageSource } from './draw';
import type { Layout } from './layout';
import type { PlaceLabels } from './placeLabels';
import type { FittedRoute } from './routeFit';

export type PrintTheme = 'magazine' | 'gold' | 'terrain';
export type IllustratedTheme = 'paper-journal' | PrintTheme;
export type ThemeId = 'paper' | 'film' | 'grape' | IllustratedTheme;

export function hasIllustrations(theme: ThemeId): theme is IllustratedTheme {
  return theme === 'paper-journal' || theme === 'magazine' || theme === 'gold' || theme === 'terrain';
}

export interface Scene {
  layout: Layout;
  data: CardData;
  route: FittedRoute;
  places: PlaceLabels;
  illustration?: HTMLCanvasElement | HTMLImageElement | null;
  background: ImageSource | null;
}

export type ThemeDraw = (ctx: CanvasRenderingContext2D, scene: Scene) => void;
