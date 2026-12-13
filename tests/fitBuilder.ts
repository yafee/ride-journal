import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';

export interface FitRecord {
  time: Date;
  lat: number;
  lon: number;
  ele: number;
}

export interface FitSession {
  startTime: Date;
  timerTimeS: number;
  distanceM: number;
  ascentM: number;
}

const SEMICIRCLES_PER_DEGREE = 2 ** 31 / 180;

/** 用 fit-file-parser 的编码器写一个最小 FIT 文件。编码器不套用缩放，这里写入已缩放的值。 */
export function buildFit(sessions: FitSession[], records: FitRecord[]): Uint8Array {
  const encoder = new FitEncoder();
  const first = sessions[0];
  encoder.writeMessage(0, [
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 }, // type = activity
    { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 }, // manufacturer
    { number: 4, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(first.startTime) },
  ]);
  for (const s of sessions) {
    encoder.writeMessage(18, [
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(s.startTime) },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: Math.round(s.timerTimeS * 1000) },
      { number: 9, size: 4, baseType: FitBaseType.Uint32, value: Math.round(s.distanceM * 100) },
      { number: 22, size: 2, baseType: FitBaseType.Uint16, value: Math.round(s.ascentM) },
    ]);
  }
  for (const r of records) {
    encoder.writeMessage(20, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(r.time) },
      { number: 0, size: 4, baseType: FitBaseType.Sint32, value: Math.round(r.lat * SEMICIRCLES_PER_DEGREE) },
      { number: 1, size: 4, baseType: FitBaseType.Sint32, value: Math.round(r.lon * SEMICIRCLES_PER_DEGREE) },
      { number: 2, size: 2, baseType: FitBaseType.Uint16, value: Math.round((r.ele + 500) * 5) },
    ]);
  }
  return encoder.close();
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
