import { ParseError } from './errors';
import { parseFit } from './parseFit';
import { parseGpx } from './parseGpx';
import type { RideData } from './types';

function isFit(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const bytes = new Uint8Array(buffer, 8, 4);
  return bytes[0] === 0x2e && bytes[1] === 0x46 && bytes[2] === 0x49 && bytes[3] === 0x54; // ".FIT"
}

/** 按文件头分派：第 8–11 字节是 .FIT 走 FIT，否则按 XML 解析为 GPX。 */
export async function parseRide(buffer: ArrayBuffer, fileName: string): Promise<RideData> {
  if (isFit(buffer)) return parseFit(buffer);

  let data: RideData;
  try {
    // TextDecoder 默认会去掉 BOM
    data = parseGpx(new TextDecoder('utf-8').decode(buffer));
  } catch (error) {
    if (error instanceof ParseError && error.code === 'gpx-corrupt') {
      if (/.gpx$/i.test(fileName)) throw error;
      if (/.fit$/i.test(fileName)) throw new ParseError('fit-corrupt');
      throw new ParseError('unsupported');
    }
    throw error;
  }
  return data;
}
