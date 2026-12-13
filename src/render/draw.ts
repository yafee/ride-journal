export interface TextStyle {
  weight?: number;
  size: number;
  family: string;
  color: string;
  /** 字距（像素）。大于 0 时逐字绘制 */
  ls?: number;
  align?: 'left' | 'center' | 'right';
  outline?: { color: string; width: number };
}

export type ImageSource = HTMLImageElement | ImageBitmap;

function applyFont(ctx: CanvasRenderingContext2D, style: TextStyle): void {
  ctx.font = `${style.weight ?? 400} ${style.size}px ${style.family}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}

/** 文字宽度，含字距 */
export function textWidth(ctx: CanvasRenderingContext2D, str: string, style: TextStyle): number {
  if (str === '') return 0;
  ctx.save();
  applyFont(ctx, style);
  const ls = style.ls ?? 0;
  let width = 0;
  if (ls === 0) {
    width = ctx.measureText(str).width;
  } else {
    for (const ch of str) width += ctx.measureText(ch).width + ls;
    width -= ls;
  }
  ctx.restore();
  return width;
}

/** 画一行文字，返回宽度。字距大于 0 时逐字绘制，不依赖 ctx.letterSpacing */
export function drawText(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, style: TextStyle): number {
  if (str === '') return 0;
  const width = textWidth(ctx, str, style);
  const startX = style.align === 'right' ? x - width : style.align === 'center' ? x - width / 2 : x;
  ctx.save();
  applyFont(ctx, style);
  ctx.fillStyle = style.color;
  const { outline } = style;
  if (outline) {
    ctx.strokeStyle = outline.color;
    ctx.lineWidth = outline.width;
    ctx.lineJoin = 'round';
  }
  const drawGlyphs = (text: string, x: number): void => {
    if (outline) ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  };
  const ls = style.ls ?? 0;
  if (ls === 0) {
    drawGlyphs(str, startX);
  } else {
    let cx = startX;
    for (const ch of str) {
      drawGlyphs(ch, cx);
      cx += ctx.measureText(ch).width + ls;
    }
  }
  ctx.restore();
  return width;
}

/** 画一行文字；太宽时按比例缩小字号 */
export function drawTextFit(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  style: TextStyle,
  maxWidth: number,
): number {
  if (str === '') return 0;
  const width = textWidth(ctx, str, style);
  const size = width > maxWidth ? Math.max(8, Math.floor((style.size * maxWidth) / width)) : style.size;
  return drawText(ctx, str, x, y, { ...style, size });
}

const NO_LINE_START = '，。！？；：、）》」』”’…';

/** 按字换行，避头尾：标点不出现在行首 */
export function wrapText(ctx: CanvasRenderingContext2D, str: string, maxWidth: number, style: TextStyle): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of str) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
    } else if (line !== '' && !NO_LINE_START.includes(ch) && textWidth(ctx, line + ch, style) > maxWidth) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** 圆角矩形路径，不依赖 ctx.roundRect */
export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 固定种子的噪点贴图，保证每次导出一致 */
export function makeNoiseTile(size: number, seed: number, alphaMax: number): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');
  if (!g) return tile;
  const image = g.createImageData(size, size);
  const rnd = mulberry32(seed);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.floor(rnd() * 255);
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = Math.floor(rnd() * alphaMax);
  }
  g.putImageData(image, 0, 0);
  return tile;
}

export function grain(
  ctx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  alpha: number,
  mode: GlobalCompositeOperation,
  w: number,
  h: number,
): void {
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = mode;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** 按 cover 方式居中裁切 */
export function drawCover(ctx: CanvasRenderingContext2D, img: ImageSource, x: number, y: number, w: number, h: number): void {
  const iw = img.width;
  const ih = img.height;
  if (iw === 0 || ih === 0) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

export function strokePolyline(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

export function marker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fill: string,
  ring: string,
  r: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** #RRGGBB + 不透明度 → rgba() */
export function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
