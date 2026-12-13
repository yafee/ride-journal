import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as journal from '../src/render/journal';
import * as cards from '../src/render/renderCard';
import { mountApp } from '../src/ui/app';

const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.removeAttribute('class');
  document.body.removeAttribute('style');
  document.body.replaceChildren();
});

async function startMobile() {
  const html = readFileSync('index.html', 'utf8');
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  let resize = () => {};
  const viewport = { matches: true, addListener(fn: () => void) { resize = fn; } };
  vi.stubGlobal('matchMedia', () => viewport);
  Object.defineProperty(get('#card'), 'getContext', { value: () => ({}) });
  const render = vi.spyOn(cards, 'renderCard').mockImplementation(() => {});
  vi.spyOn(journal, 'loadJournalArt').mockResolvedValue(null);
  mountApp();
  await vi.waitFor(() => expect(render).toHaveBeenCalled());
  return { render, setMobile(value: boolean) { viewport.matches = value; resize(); } };
}

it('手机端默认展示示例与主题面板，切换插画、收起面板、放大预览均保留选择', async () => {
  const { render } = await startMobile();
  expect(render.mock.lastCall?.[1].theme).toBe('paper-journal');
  expect(document.querySelector('#preview-size')).toBeNull();
  expect(get('#card').getAttribute('aria-label')).toBe('放大预览');
  expect(get('.selected').dataset.panel).toBe('theme');
  expect(document.querySelectorAll('#theme-seg img')).toHaveLength(5);
  expect(get('#theme-seg button').dataset.theme).toBe('paper-journal');
  get('[data-tool=art]').click();
  expect(get('.selected').dataset.panel).toBe('art');
  get('#art-off').click();
  expect(get('#art-off').getAttribute('aria-pressed')).toBe('true');
  get('#series-seg [data-series=mini-etch]').click();
  get('[data-illustration=mini-etch-city]').click();
  get('#card').click();
  expect(get('#app').classList.contains('expanded')).toBe(true);
  expect(get('#card').getAttribute('aria-label')).toBe('返回编辑');
  get('#card').click();
  expect(get('#app').classList.contains('expanded')).toBe(false);
  get('#collapse-panel').click();
  expect(get('.side.right').classList.contains('collapsed')).toBe(true);
  get('[data-tool=theme]').click();
  get('[data-theme=paper]').click();
  expect(get('[data-tool=art]').hidden).toBe(true);
  get('[data-theme=paper-journal]').click();
  expect(get('[data-tool=art]').hidden).toBe(false);
  expect(get('[data-illustration=mini-etch-city]').getAttribute('aria-pressed')).toBe('true');
});

it('点击背景图直接选图，取消不改变编辑面板和已选图片，手机和桌面复用清除按钮', async () => {
  const { render, setMobile } = await startMobile();
  const image = { close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(image));
  expect(document.querySelector('#size-seg, [data-size], [data-tool=canvas]')).toBeNull();
  const background = get('[data-tool=background]');
  const input = get('#bg-input');
  const pick = vi.spyOn(input, 'click');
  const clear = get('#mobile-tools #bg-clear') as HTMLButtonElement;
  background.click();
  expect(pick).toHaveBeenCalledOnce();
  expect(get('.selected').dataset.panel).toBe('theme');
  expect(document.querySelector('dialog[open], [data-panel=background]')).toBeNull();
  expect(clear.disabled).toBe(true);
  Object.defineProperty(input, 'files', { value: [new File(['image'], 'bg.jpg')] });
  input.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].background).toBe(image));
  expect(clear.disabled).toBe(false);
  get('[data-theme=paper]').click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1]).toMatchObject({
    theme: 'paper', size: '3x4', background: image,
  }));
  get('#collapse-panel').click();
  background.click();
  expect(pick).toHaveBeenCalledTimes(2);
  input.dispatchEvent(new Event('cancel'));
  expect(get('.side.right').classList.contains('collapsed')).toBe(true);
  expect(render.mock.lastCall?.[1].background).toBe(image);
  setMobile(false);
  expect(get('#background-settings #bg-clear')).toBe(clear);
  setMobile(true);
  expect(get('#mobile-tools #bg-clear')).toBe(clear);
  clear.click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].background).toBeNull());
  expect(image.close).toHaveBeenCalledOnce();
  expect(clear.disabled).toBe(true);
});

it('周边地名默认开启，关闭后跨主题和布局保持选择，起终点不受影响', async () => {
  const { render, setMobile } = await startMobile();
  const places = render.mock.lastCall![1].places;
  expect(places.showNearby).toBe(true);
  get('[data-tool=places]').click();
  get('#show-nearby').click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].places.showNearby).toBe(false));
  get('[data-tool=theme]').click();
  get('[data-theme=paper]').click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].theme).toBe('paper'));
  expect(render.mock.lastCall?.[1].places).toEqual({ ...places, showNearby: false });
  setMobile(false);
  get('#show-nearby').click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].places).toEqual(places));
});

it('手机与桌面复用轨迹、文字、导入及导出控件，切换布局时关闭弹窗', async () => {
  const { setMobile, render } = await startMobile();
  const save = get('#mobile-header #export-btn');
  const upload = get('#import-dialog #file-input');
  expect(upload.matches('input[type="file"]:enabled:not([hidden]):not([accept])')).toBe(true);
  get('[data-tool=text]').click();
  const title = get('#title-input') as HTMLInputElement;
  title.value = '骑到湖畔';
  title.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].data.title).toBe('骑到湖畔'));
  get('#open-import').click();
  expect(get('#import-dialog').hasAttribute('open')).toBe(true);
  setMobile(false);
  expect(get('#import-dialog').hasAttribute('open')).toBe(false);
  expect(get('#card').hasAttribute('role')).toBe(false);
  expect(get('.left #file-input')).toBe(upload);
  expect(get('.right #export-btn')).toBe(save);
  expect(get('.art-heading #art-off')).toBeTruthy();
  setMobile(true);
  expect(get('#mobile-header #export-btn')).toBe(save);
  expect(get('#import-dialog #file-input')).toBe(upload);
  expect(get('#title-input')).toBe(title);
  expect(title.value).toBe('骑到湖畔');
  expect(get('#card').hidden).toBe(false);
});
