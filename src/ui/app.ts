import { ParseError } from '../core/errors';
import { formatAscent, formatDate, formatDistance, formatDuration, formatSpeed, parseDateText, weekdayAbbr } from '../core/format';
import { parseRide } from '../core/parse';
import { parseGpx } from '../core/parseGpx';
import { loadPlaceCatalog } from '../core/placeCatalog';
import { matchPlaces } from '../core/places';
import { buildRoute, type RoutePath } from '../core/route';
import { buildSamplePoints } from '../core/sample';
import { computeStats } from '../core/stats';
import type { RideData, RideStats } from '../core/types';
import { exportPng } from '../export';
import { ensureFonts } from '../fonts';
import type { CardData } from '../render/cardData';
import type { ImageSource } from '../render/draw';
import { JOURNAL, JOURNAL_STYLES, SERIES, isEtching, journalProfile, loadJournalArt, type JournalStyle } from '../render/journal';
import { LAYOUTS, type SizeId } from '../render/layout';
import type { PlaceLabels } from '../render/placeLabels';
import { renderCard, THEMES } from '../render/renderCard';
import { hasIllustrations, type IllustratedTheme, type ThemeId } from '../render/theme';
import { mobileViewport, mountMobile } from './mobile';

interface State {
  ride: RideData | null;
  stats: RideStats | null;
  route: RoutePath | null;
  journalRoute: RoutePath | null;
  styles: Record<IllustratedTheme, JournalStyle | null>;
  profile: ReturnType<typeof journalProfile>;
  editedTitle: boolean;
  source: string;
  theme: ThemeId;
  title: string;
  date: string;
  note: string;
  sign: string;
  placeStart: string;
  placeEnd: string;
  background: ImageSource | null;
}

export interface AppOptions {
  theme?: ThemeId;
  /** 仅供开发模式的截图脚本指定比例。 */
  size?: SizeId;
  /** 开发模式：背景图的路径 */
  backgroundUrl?: string;
  /** 开发模式：要载入的 GPX 文件路径 */
  fileUrl?: string;
  /** 开发模式：载入内置示例 */
  sample?: boolean;
  /** 开发模式：只显示画布，原始尺寸，供截图 */
  shot?: boolean;
}

const SAMPLE_TEXT = { title: '环湖一圈', date: '2026.12.06', note: '风很大，但湖很美。下次还来。', sign: '小满' };
const MINITOOL = import.meta.env.MODE === 'minitool';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`找不到 #${id}`);
  return el as T;
}

export function mountApp(options: AppOptions = {}): void {
  const viewport = options.shot ? undefined : mobileViewport();
  const mobileStart = viewport?.matches && !options.fileUrl && !options.sample && !options.theme;
  const state: State = {
    ride: null,
    stats: null,
    route: null,
    journalRoute: null,
    styles: {
      'paper-journal': mobileStart ? JOURNAL_STYLES.find(s => s.id === 'mini-etch-lake')! : JOURNAL_STYLES[0],
      magazine: null, gold: null,
      terrain: JOURNAL_STYLES.find(s => s.id === 'screen-forest') ?? null,
    },
    profile: { title: '', subtitle: '' },
    editedTitle: false,
    source: '',
    theme: options.theme ?? (mobileStart ? 'paper-journal' : 'paper'),
    title: '',
    date: '',
    note: '',
    sign: '',
    placeStart: '',
    placeEnd: '',
    background: null,
  };

  const canvas = byId<HTMLCanvasElement>('card');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器不支持 Canvas 2D');
  // 函数声明会被提升，闭包里拿不到上面那次判空收窄，所以再绑一个确定类型的常量。
  const ctx: CanvasRenderingContext2D = context;

  const inputs = {
    title: byId<HTMLInputElement>('title-input'),
    date: byId<HTMLInputElement>('date-input'),
    note: byId<HTMLInputElement>('note-input'),
    sign: byId<HTMLInputElement>('sign-input'),
  };
  const placeInputs = {
    nearby: byId<HTMLInputElement>('show-nearby'),
    start: byId<HTMLInputElement>('place-start-input'),
    end: byId<HTMLInputElement>('place-end-input'),
  };
  const message = byId('message');
  const exportBtn = byId<HTMLButtonElement>('export-btn');
  const bgClear = byId<HTMLButtonElement>('bg-clear');

  let renderSeq = 0;
  let rideSeq = 0;
  let backgroundSeq = 0;
  let initialized = false;

  function showMessage(text: string, kind: 'info' | 'error' | 'loaded'): void {
    message.textContent = text;
    message.className = `message ${kind}`;
  }

  function titleForTheme(): string {
    if (!hasIllustrations(state.theme)) return state.title;
    return (state.editedTitle && state.title.trim()) || state.profile.title;
  }

  function syncInputs(): void {
    inputs.title.value = state.editedTitle ? state.title : titleForTheme();
    inputs.date.value = state.date;
    inputs.note.value = state.note;
    inputs.sign.value = state.sign;
    placeInputs.start.value = state.placeStart;
    placeInputs.end.value = state.placeEnd;
  }

  /** 一个地名都没匹配到时，在载入消息后面补一句 */
  function loadedMessage(text: string): string {
    const none = state.placeStart === '' && state.placeEnd === '';
    return none ? `${text} · 未匹配到地名，可手动填写` : text;
  }

  function syncButtons(): void {
    for (const btn of themeSeg.querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.theme === state.theme));
    }
    const theme = state.theme;
    const journal = theme === 'paper-journal';
    const illustrated = hasIllustrations(theme);
    styleSection.hidden = !illustrated;
    mobile?.showArtTool(illustrated);
    if (illustrated) {
      const style = state.styles[theme];
      const series = style?.series ?? 'etch';
      artOff.setAttribute('aria-pressed', String(!style));
      styleSeg.dataset.series = series;
      styleSeg.dataset.tone = journal && isEtching(series) ? 'warm' : 'original';
      for (const btn of seriesSeg.querySelectorAll<HTMLButtonElement>('button[data-series]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.series === series));
      }
      for (const btn of styleSeg.querySelectorAll('button')) {
        btn.hidden = btn.dataset.series !== series;
        btn.setAttribute('aria-pressed', String(btn.dataset.illustration === style?.id));
      }
    }
    inputs.title.placeholder = illustrated ? state.profile.title : '';
    bgClear.disabled = state.background === null;
  }

  function updateInfo(): void {
    const s = state.stats;
    if (!s) return;
    byId('info-source').textContent = state.source;
    byId('info-distance').textContent = `${formatDistance(s.distanceKm)} km`;
    byId('info-time').textContent = formatDuration(s.movingTimeS);
    byId('info-speed').textContent = s.avgSpeedKmh === null ? '—' : `${formatSpeed(s.avgSpeedKmh)} km/h`;
    byId('info-ascent').textContent = s.ascentM === null ? '—' : `${formatAscent(s.ascentM)} m`;
  }

  async function render(): Promise<void> {
    const seq = ++renderSeq;
    if (MINITOOL) {
      canvas.dispatchEvent(new CustomEvent('ride-card-preview', { detail: false }));
    }
    const empty = byId('empty');
    const info = byId('ride-info');
    if (!state.ride || !state.stats || !state.route) {
      canvas.hidden = true;
      empty.hidden = false;
      info.hidden = true;
      if (!MINITOOL) exportBtn.disabled = true;
      return;
    }
    if (!MINITOOL) exportBtn.disabled = true;
    const journal = state.theme === 'paper-journal';
    const size = options.shot && !journal ? options.size ?? '3x4' : '3x4';
    const title = titleForTheme();
    const theme = state.theme;
    const illustrated = hasIllustrations(theme);
    const style = illustrated ? state.styles[theme] : null;
    const tone = journal && isEtching(style?.series) ? 'warm' : 'original';
    const [, illustration] = await Promise.all([ensureFonts(), style ? loadJournalArt(style, tone) : null]);
    if (seq !== renderSeq) return; // 有更新的重绘在排队

    const { w, h } = LAYOUTS[size];
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const s = state.stats;
    const data: CardData = {
      distance: formatDistance(s.distanceKm),
      time: formatDuration(s.movingTimeS),
      speed: formatSpeed(s.avgSpeedKmh),
      ascent: formatAscent(s.ascentM),
      title,
      subtitle: illustrated ? state.profile.subtitle : undefined,
      date: state.date,
      weekday: weekdayAbbr(state.date),
      note: state.note,
      sign: state.sign,
    };
    const places: PlaceLabels = {
      start: state.placeStart,
      end: state.placeEnd,
      waypoints: [],
      showNearby: placeInputs.nearby.checked,
    };
    const route = illustrated ? (state.journalRoute ??= buildRoute(state.ride.points, JOURNAL.route)) : state.route;
    renderCard(ctx, { theme: state.theme, size, data, route, places, background: state.background, illustration });

    empty.hidden = true;
    canvas.hidden = false;
    info.hidden = false;
    if (MINITOOL) {
      canvas.dispatchEvent(new CustomEvent('ride-card-preview', { detail: true }));
    } else {
      exportBtn.disabled = false;
    }
    updateInfo();
    if (initialized) (window as unknown as { __cardReady?: boolean }).__cardReady = true;
  }

  function setRide(ride: RideData, source: string, text?: typeof SAMPLE_TEXT): void {
    state.ride = ride;
    state.journalRoute = null;
    state.editedTitle = false;
    state.stats = computeStats(ride);
    state.route = buildRoute(ride.points);
    state.source = source;
    state.title = text?.title ?? ride.trackName ?? '骑行记录';
    const match = matchPlaces(ride);
    // 沿途地物仅用于识别线路标题，不加入卡片标注。
    state.profile = journalProfile(ride.trackName ?? '', match, state.route);
    const start = state.stats.startTime;
    // 中国离线县区库命中时，UTC 时间按当地东八区日历日展示。
    state.date = text?.date ?? ride.localDate ?? (!start ? '' : match.start
      ? new Date(start.getTime() + 8 * 3600000).toISOString().slice(0, 10).replace(/-/g, '.')
      : formatDate(start));
    state.note = text?.note ?? '';
    state.sign = text?.sign ?? '';
    // 地名只在导入时匹配一次；之后改字、清空只重绘
    state.placeStart = match.start;
    state.placeEnd = match.end;
    syncInputs();
    syncButtons();
    void render();
  }

  function describeError(error: unknown): string {
    if (error instanceof ParseError) return error.message;
    return '读取文件失败';
  }

  async function loadRide(getRide: () => RideData | Promise<RideData>, source: string, messageText: string, defaults?: typeof SAMPLE_TEXT): Promise<void> {
    const seq = ++rideSeq;
    try {
      if (MINITOOL) showMessage('正在读取骑行记录…', 'info');
      const ride = await getRide();
      const hasPlaces = MINITOOL ? await loadPlaceCatalog().then(() => true, () => false) : true;
      if (seq !== rideSeq) return;
      setRide(ride, source, defaults);
      mobile?.closeImport();
      if (hasPlaces) showMessage(loadedMessage(messageText), 'loaded');
      else showMessage(`${messageText} · 离线地名暂不可用，可重新导入重试`, 'info');
    } catch (error) {
      if (seq === rideSeq) showMessage(describeError(error), 'error');
    }
  }

  function loadSample(): Promise<void> {
    return loadRide(() => ({ points: buildSamplePoints(), trackName: SAMPLE_TEXT.title }), '示例数据', '已载入示例数据', SAMPLE_TEXT);
  }

  function releaseBackground(): void {
    if (state.background && 'close' in state.background) state.background.close();
    state.background = null;
  }

  async function decodeBackground(blob: Blob): Promise<ImageSource> {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(blob);
      } catch {
        // 部分 WebView 只能通过 img 解码相同的图片格式。
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('图片无法解码'));
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function loadBackground(blob: Blob): Promise<void> {
    const seq = ++backgroundSeq;
    try {
      const decoded = await decodeBackground(blob);
      if (seq !== backgroundSeq) {
        if ('close' in decoded) decoded.close();
        return;
      }
      releaseBackground();
      state.background = decoded;
      showMessage('背景图已设置', 'loaded');
    } catch {
      if (seq !== backgroundSeq) return;
      releaseBackground();
      showMessage('背景图无法读取，已用纯色底', 'error');
    }
    syncButtons();
    await render();
  }

  // 主题按钮
  const themeSeg = byId('theme-seg');
  for (const t of THEMES) {
    if (t.hidden) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.theme = t.id;
    btn.innerHTML = `<span class="swatch ${t.id}"></span>${t.name}`;
    btn.addEventListener('click', () => {
      state.theme = t.id;
      if (!state.editedTitle) inputs.title.value = titleForTheme();
      syncButtons();
      void render();
    });
    themeSeg.appendChild(btn);
  }
  const styleSection = byId('journal-style');
  const styleSeg = byId('illustration-seg');
  const artOff = byId('art-off');
  const seriesSeg = byId('series-seg');
  function selectArt(style: JournalStyle | null) {
    const theme = state.theme;
    if (!hasIllustrations(theme) || state.styles[theme] === style) return;
    state.styles[theme] = style;
    syncButtons();
    void render();
  }
  artOff.addEventListener('click', () => selectArt(null));
  for (const series of SERIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.series = series.id;
    btn.textContent = series.name;
    btn.addEventListener('click', () => {
      if (!hasIllustrations(state.theme)) return;
      const current = state.styles[state.theme];
      if (current?.series === series.id) return;
      const options = JOURNAL_STYLES.filter(s => s.series === series.id);
      selectArt(options.find(s => s.scene === current?.scene) ?? options[0]);
    });
    seriesSeg.appendChild(btn);
  }
  for (const style of JOURNAL_STYLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.illustration = style.id;
    btn.dataset.series = style.series;
    btn.setAttribute('aria-label', style.name);
    const thumbnail = document.createElement('img');
    thumbnail.src = style.url;
    thumbnail.alt = '';
    btn.append(thumbnail, style.name);
    btn.addEventListener('click', () => selectArt(style));
    styleSeg.appendChild(btn);
  }

  // 文字
  const textFields: [keyof typeof inputs, 'title' | 'date' | 'note' | 'sign'][] = [
    ['title', 'title'],
    ['date', 'date'],
    ['note', 'note'],
    ['sign', 'sign'],
  ];
  for (const [key, field] of textFields) {
    inputs[key].addEventListener('input', () => {
      state[field] = inputs[key].value;
      if (field === 'title') state.editedTitle = true;
      void render();
    });
  }

  // 地名：只改字和清空，不重新匹配
  placeInputs.nearby.addEventListener('change', () => void render());
  placeInputs.start.addEventListener('input', () => {
    state.placeStart = placeInputs.start.value;
    void render();
  });
  placeInputs.end.addEventListener('input', () => {
    state.placeEnd = placeInputs.end.value;
    void render();
  });

  if (MINITOOL) {
    const textInput = byId<HTMLTextAreaElement>('track-text');
    const importButton = byId<HTMLButtonElement>('import-track-text');
    importButton.addEventListener('click', () => {
      const text = textInput.value.trim();
      if (!text) {
        showMessage('请先粘贴 GPX 文本或 FIT Base64。', 'error');
        return;
      }
      const isGpx = text.charAt(0) === '<';
      const source = isGpx ? 'GPX 文本' : 'FIT Base64';
      void loadRide(() => {
        if (isGpx) return parseGpx(text);
        let binary: string;
        try {
          binary = atob(text.replace(/\s/g, ''));
        } catch {
          throw new ParseError('fit-corrupt');
        }
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return parseRide(bytes.buffer, '轨迹.fit');
      }, source, `已载入 ${source}`);
    });
    textInput.disabled = false;
    importButton.disabled = false;
  } else {
    const dropzone = byId('dropzone');
    const fileInput = byId<HTMLInputElement>('file-input');
    const loadFile = (file: File) => loadRide(async () => parseRide(await file.arrayBuffer(), file.name), file.name, `已载入 ${file.name}`);
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) void loadFile(file);
      fileInput.value = '';
    });
    document.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('over');
    });
    document.addEventListener('dragleave', () => dropzone.classList.remove('over'));
    document.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('over');
      const file = e.dataTransfer?.files[0];
      if (file) void loadFile(file);
    });
  }
  const sampleButton = byId<HTMLButtonElement>('sample-btn');
  sampleButton.addEventListener('click', () => { void loadSample(); });
  sampleButton.disabled = false;

  // 背景图
  const bgInput = byId<HTMLInputElement>('bg-input');
  bgInput.addEventListener('change', () => {
    const file = bgInput.files?.[0];
    if (file) void loadBackground(file);
    bgInput.value = '';
  });
  bgInput.disabled = false;
  bgClear.addEventListener('click', () => {
    backgroundSeq++;
    releaseBackground();
    syncButtons();
    showMessage('背景图已清除', 'loaded');
    void render();
  });

  if (!MINITOOL) {
    exportBtn.addEventListener('click', async () => {
      if (!state.ride || exportBtn.disabled) return;
      try {
        const date = parseDateText(state.date) ?? new Date();
        await exportPng(canvas, `ride-${formatDate(date).replace(/\./g, '-')}-${state.theme === 'paper-journal' ? 'journal' : state.theme}.png`);
      } catch (error) {
        showMessage(error instanceof Error ? error.message : '导出失败，请重试。', 'error');
      }
    });
  }

  if (options.shot) document.body.classList.add('shot');
  const mobile = viewport && mountMobile(viewport, MINITOOL);
  if (MINITOOL) showMessage('', 'info');
  syncButtons();
  syncInputs();

  void (async () => {
    if (mobileStart) {
      initialized = true;
      await loadSample();
      return;
    }
    if (import.meta.env.DEV) {
      if (options.backgroundUrl) await loadBackground(await (await fetch(options.backgroundUrl)).blob());
      if (options.fileUrl) {
        const fileUrl = options.fileUrl;
        await loadRide(async () => parseRide(await (await fetch(fileUrl)).arrayBuffer(), fileUrl), fileUrl, `已载入 ${fileUrl}`);
      } else if (options.sample) {
        await loadSample();
      }
    }
    initialized = true;
    await render();
    (window as unknown as { __cardReady?: boolean }).__cardReady = true;
  })();
}
