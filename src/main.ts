import './ui/style.css';
import './ui/mobile.css';
import type { SizeId } from './render/layout';
import { THEMES } from './render/renderCard';
import type { ThemeId } from './render/theme';
import { mountApp } from './ui/app';

const q = new URLSearchParams(location.search);
const isTheme = (v: string | null): v is ThemeId => THEMES.some(({ id }) => id === v);
const isSize = (v: string | null): v is SizeId => v === '3x4' || v === '1x1' || v === '9x16';
const theme = q.get('theme');
const size = q.get('size');

// URL 参数只在开发模式下生效，供截图 QA 使用
mountApp(
  import.meta.env.DEV
    ? {
        theme: isTheme(theme) ? theme : undefined,
        size: isSize(size) ? size : undefined,
        backgroundUrl: q.get('bg') ?? undefined,
        fileUrl: q.get('file') ?? undefined,
        sample: q.get('sample') === '1',
        shot: q.get('shot') === '1',
      }
    : {},
);
