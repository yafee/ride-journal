/** 画卡片要用的文字和已格式化的数字 */
export interface CardData {
  /** 距离，如 86.4 */
  distance: string;
  /** 用时，如 2:41:07；缺失为 — */
  time: string;
  /** 均速，如 32.2；缺失为 — */
  speed: string;
  /** 爬升，如 1,024；缺失为 — */
  ascent: string;
  title: string;
  subtitle?: string;
  /** YYYY.MM.DD */
  date: string;
  /** 英文星期缩写，如 SUN；日期无效时为 null */
  weekday: string | null;
  note: string;
  sign: string;
}
