export type ParseErrorCode = 'unsupported' | 'gpx-corrupt' | 'fit-corrupt' | 'no-track';

const MESSAGES: Record<ParseErrorCode, string> = {
  unsupported: '只支持 GPX 和 FIT 文件',
  'gpx-corrupt': 'GPX 文件损坏，无法解析',
  'fit-corrupt': 'FIT 文件损坏，无法解析',
  'no-track': '缺少有效骑行轨迹',
};

export class ParseError extends Error {
  constructor(public readonly code: ParseErrorCode) {
    super(MESSAGES[code]);
    this.name = 'ParseError';
  }
}
