// PNG 签名和固定长度的 IHDR 数据块之后可以写入文本元数据块。
const PNG_HEADER_BYTES = 8 + 12 + 13;
const MAP_CREDITS = [
  'Place names: GeoNames, https://www.geonames.org/ (CC BY 4.0).',
  'Selected landmarks: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright (ODbL).',
  'Simplified shorelines: HydroLAKES v1, Messager et al. (2016), https://doi.org/10.1038/ncomms13603 (CC BY 4.0).',
  'CC BY 4.0: https://creativecommons.org/licenses/by/4.0/',
].join('\n');

function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ -1) >>> 0;
}

function addMapCredits(png: Blob): Blob {
  const encoder = new TextEncoder();
  // iTXt 的压缩标记和方式均为零，语言及译名留空，正文使用 UTF-8。
  const data = encoder.encode(`Copyright\0\0\0\0\0${MAP_CREDITS}`);
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(encoder.encode('iTXt'), 4);
  chunk.set(data, 8);
  view.setUint32(data.length + 8, crc32(chunk.subarray(4, data.length + 8)));
  return new Blob([png.slice(0, PNG_HEADER_BYTES), chunk, png.slice(PNG_HEADER_BYTES)], { type: 'image/png' });
}

export async function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('导出失败');
  return addMapCredits(blob);
}

/** 浏览器版通过文件下载保存 PNG。 */
export async function exportPng(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  const url = URL.createObjectURL(await encodePng(canvas));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
