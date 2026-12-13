// 仅用作山野主题的装饰底纹，和 GPX 的实际海拔数据相互独立。
function field(x: number, y: number): number {
  const u = x + 32 * Math.sin(y / 92) + 8 * Math.cos(y / 21 + x / 54);
  const v = y + 41 * Math.cos(x / 137) + 9 * Math.sin(x / 37 - y / 47);
  return 8 * Math.cos(u / 122) + 10 * Math.sin(v / 173) +
    4 * Math.sin((u - v) / 97) + 1.5 * Math.cos((u + v) / 53);
}

let contours: Path2D[] | undefined;
function buildContours() {
  const paths = [new Path2D(), new Path2D()];
  const step = 6;
  const row = (y: number) => Array.from({ length: 181 }, (_, x) => field(x * step, y));
  let top = row(0);
  for (let y = 0; y < 1920; y += step) {
    const bottom = row(y + step);
    for (let i = 0; i < top.length - 1; i++) {
      const a = top[i], b = top[i + 1], c = bottom[i + 1], d = bottom[i];
      const x = i * step;
      for (let n = Math.ceil(Math.min(a, b, c, d)); n <= Math.max(a, b, c, d); n++) {
        const path = paths[n % 5 === 0 ? 1 : 0];
        let first = true;
        function vertex(px: number, py: number) {
          if (first) path.moveTo(px, py);
          else path.lineTo(px, py);
          first = !first;
        }
        if ((a < n) !== (b < n)) vertex(x + step * (n - a) / (b - a), y);
        if ((b < n) !== (c < n)) vertex(x + step, y + step * (n - b) / (c - b));
        if ((c < n) !== (d < n)) vertex(x + step * (n - d) / (c - d), y + step);
        if ((d < n) !== (a < n)) vertex(x, y + step * (n - a) / (d - a));
      }
    }
    top = bottom;
  }
  return paths;
}

export function drawContours(ctx: CanvasRenderingContext2D, height: number) {
  if (typeof Path2D === 'undefined') return;
  contours ??= buildContours();
  ctx.save();
  const color = ctx.createLinearGradient(0, 0, 0, height);
  color.addColorStop(0, 'rgba(39,96,64,.10)');
  color.addColorStop(0.35, 'rgba(39,96,64,.23)');
  color.addColorStop(0.76, 'rgba(39,96,64,.18)');
  color.addColorStop(1, 'rgba(39,96,64,.06)');
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke(contours[0]);
  ctx.lineWidth = 2.2;
  ctx.stroke(contours[1]);
  ctx.restore();
}
