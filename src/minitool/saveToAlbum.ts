import { encodePng } from '../export';

interface LaunchOptions {
  miniToolEnv?: { buildVersion?: string | number };
}

interface AlbumBridge {
  getLaunchOptions?: () => Promise<LaunchOptions>;
  writeTempFile?: (options: { data: string }) => Promise<{ filePath?: string }>;
  saveImageToPhotosAlbum?: (options: { filePath: string }) => Promise<unknown>;
}

declare global {
  interface Window {
    xhs?: { launchOptions?: LaunchOptions; miniTool?: AlbumBridge };
  }
}

const MIN_ALBUM_VERSION = 9420;
const card = document.querySelector<HTMLCanvasElement>('#card')!;
const saveButton = document.querySelector<HTMLButtonElement>('#export-btn')!;
const exportLabel = saveButton.textContent;
const status = document.querySelector<HTMLElement>('#message')!;

let cardReady = false;
let previewRevision = 0;
let preparedImage: string | null = null;
let operation: 'preparing' | 'saving' | null = null;

function clientVersion(options: LaunchOptions | undefined): number | null {
  const value = options?.miniToolEnv?.buildVersion;
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^[1-9]\d{6,}$/.test(String(value))) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) ? Math.floor(version / 1000) : null;
}

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('图片编码失败'));
    reader.onerror = reader.onabort = () => reject(new Error('图片编码失败'));
    reader.readAsDataURL(blob);
  });
}

async function prepareAlbumImage(): Promise<string> {
  const xhs = window.xhs;
  const bridge = xhs?.miniTool;
  if (!bridge) throw new Error('当前环境无法保存相册，请在小红书 App 中打开。');
  let version = clientVersion(xhs?.launchOptions);
  if (version === null && typeof bridge.getLaunchOptions === 'function') {
    const options = await bridge.getLaunchOptions().catch(() => undefined);
    version = clientVersion(options);
  }
  if (version === null || version < MIN_ALBUM_VERSION) {
    throw new Error('请在支持相册保存的小红书 App 9.42 或更新版本中打开。');
  }

  const data = await asDataUrl(await encodePng(card));
  if (typeof bridge.writeTempFile !== 'function') return data;
  const { filePath } = await bridge.writeTempFile({ data });
  if (!filePath) throw new Error('无法准备相册图片，请重试。');
  return filePath;
}

function syncButton(): void {
  saveButton.disabled = !cardReady || operation !== null;
  saveButton.textContent = operation === 'preparing' ? '导出中…'
    : operation === 'saving' ? '保存中…'
    : preparedImage ? '保存到相册' : exportLabel;
}

function showStatus(message: string, kind: 'info' | 'error'): void {
  status.textContent = message;
  status.className = `message ${kind}`;
}

function finishOperation(): void {
  operation = null;
  syncButton();
}

function reportError(error: unknown): void {
  finishOperation();
  showStatus(error instanceof Error ? error.message : '保存失败，请检查相册权限后重试。', 'error');
}

card.addEventListener('ride-card-preview', (event) => {
  cardReady = event instanceof CustomEvent && event.detail === true;
  if (!cardReady) {
    previewRevision++;
    preparedImage = null;
  }
  syncButton();
});

saveButton.addEventListener('click', (event) => {
  if (!event.isTrusted || !cardReady || operation !== null) return;
  const filePath = preparedImage;
  if (!filePath) {
    const revision = previewRevision;
    operation = 'preparing';
    syncButton();
    void prepareAlbumImage().then((path) => {
      if (revision === previewRevision) {
        preparedImage = path;
        showStatus('图片已准备好，请点击「保存到相册」。', 'info');
      }
      finishOperation();
    }, (error) => {
      if (revision === previewRevision) reportError(error);
      else finishOperation();
    });
    return;
  }

  preparedImage = null;
  operation = 'saving';
  syncButton();
  try {
    if (typeof window.xhs?.miniTool?.saveImageToPhotosAlbum !== 'function') {
      throw new Error('当前环境无法保存相册，请在小红书 App 中打开。');
    }
    // 在用户确认的点击中同步调用原生接口。异步回调只更新页面状态。
    const result = window.xhs.miniTool.saveImageToPhotosAlbum({ filePath });
    void result.then(() => {
      finishOperation();
      showStatus('骑行卡片已保存到相册。', 'info');
    }, reportError);
  } catch (error) {
    reportError(error);
  }
});
