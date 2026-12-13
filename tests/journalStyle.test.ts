import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as journal from '../src/render/journal';
import * as cards from '../src/render/renderCard';
import { mountApp } from '../src/ui/app';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('只按手选风格绘制插画，标题、地名、主题与记录切换不改选择', async () => {
  const html = readFileSync('index.html', 'utf8');
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  Object.defineProperty(get('#card'), 'getContext', { value: () => ({}) });
  const render = vi.spyOn(cards, 'renderCard').mockImplementation(() => {});
  const art = vi.spyOn(journal, 'loadJournalArt').mockResolvedValue(null);
  mountApp();
  const section = get('#journal-style');
  expect(get('#theme-seg button').dataset.theme).toBe('paper-journal');
  expect(section.hidden).toBe(true);
  get('[data-theme="paper-journal"]').click();
  expect(section.hidden).toBe(false);
  expect(get('[data-illustration="sunset"]').getAttribute('aria-pressed')).toBe('true');
  get('[data-illustration="touring"]').click();
  get('#sample-btn').click();
  await vi.waitFor(() => expect(render).toHaveBeenCalled());
  expect(document.querySelector('[id^="place-way"]')).toBeNull();
  expect(render.mock.lastCall?.[1].places).toEqual({ start: '滨江区', end: '滨江区', waypoints: [], showNearby: true });
  for (const selector of ['#title-input', '#place-start-input']) {
    const input = get(selector) as HTMLInputElement;
    input.value = '环巢湖';
    input.dispatchEvent(new Event('input'));
  }
  get('[data-theme="paper"]').click();
  expect(section.hidden).toBe(true);
  get('[data-theme="paper-journal"]').click();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].data.title).toBe('环巢湖'));
  expect(render.mock.lastCall?.[1].places).toEqual({ start: '环巢湖', end: '滨江区', waypoints: [], showNearby: true });
  expect(art).toHaveBeenCalled();
  expect(art.mock.calls.every(([style]) => style.id === 'touring')).toBe(true);
  expect(get('[data-illustration="touring"]').getAttribute('aria-pressed')).toBe('true');
  get('[data-illustration="mini-velo"]').click();
  await vi.waitFor(() => expect(art.mock.lastCall?.[0].id).toBe('mini-velo'));
  expect(get('[data-illustration="mini-velo"]').getAttribute('aria-pressed')).toBe('true');
  get('[data-illustration="sunset"]').click();
  await vi.waitFor(() => expect(art.mock.lastCall?.[0].id).toBe('sunset'));
  expect(render.mock.lastCall?.[1].data.subtitle).toBe('');
});

it('四个图文主题分别保留选择，切换插画系列时保留场景，可关闭插画', async () => {
  const html = readFileSync('index.html', 'utf8');
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  Object.defineProperty(get('#card'), 'getContext', { value: () => ({}) });
  const render = vi.spyOn(cards, 'renderCard').mockImplementation(() => {});
  const art = vi.spyOn(journal, 'loadJournalArt').mockResolvedValue(document.createElement('canvas'));
  mountApp();
  const theme = (key: string) => get('[data-theme="' + key + '"]').click();
  const series = (key: string) => get('#series-seg [data-series="' + key + '"]').click();
  const chosen = () => document.querySelector<HTMLElement>('[data-illustration][aria-pressed=true]')?.dataset.illustration;
  get('#sample-btn').click();
  await vi.waitFor(() => expect(render).toHaveBeenCalled());
  theme('paper-journal');
  series('etch');
  get('[data-illustration=etch-climb]').click();
  expect(document.querySelector('#etch-tone, button[data-tone]')).toBeNull();
  expect(get('#illustration-seg').dataset.tone).toBe('warm');
  expect(art.mock.lastCall?.[1]).toBe('warm');
  series('mini-etch');
  expect(chosen()).toBe('mini-etch-climb');
  expect(get('#illustration-seg').dataset.tone).toBe('warm');
  expect(art.mock.lastCall?.[1]).toBe('warm');
  expect(document.querySelectorAll('#illustration-seg button:not([hidden])')).toHaveLength(6);
  series('screen');
  expect(art.mock.lastCall?.[1]).toBe('original');
  expect(chosen()).toBe('screen-climb');
  series('etch');
  expect(chosen()).toBe('etch-climb');
  expect(art.mock.lastCall?.[1]).toBe('warm');
  series('screen');
  theme('terrain');
  expect(chosen()).toBe('screen-forest');
  get('#art-off').click();
  expect(chosen()).toBeUndefined();
  theme('gold');
  series('etch');
  get('[data-illustration=etch-city]').click();
  expect(art.mock.lastCall?.[0].id).toBe('etch-city');
  expect(art.mock.lastCall?.[1]).toBe('original');
  theme('magazine');
  expect(chosen()).toBeUndefined();
  expect(document.querySelector('#size-seg, [data-size]')).toBeNull();
  await vi.waitFor(() => expect(render.mock.lastCall?.[1]).toMatchObject({
    theme: 'magazine', size: '3x4', illustration: null,
  }));
  theme('paper-journal');
  expect(chosen()).toBe('screen-climb');
  theme('terrain');
  expect(chosen()).toBeUndefined();
  theme('gold');
  expect(chosen()).toBe('etch-city');
  await vi.waitFor(() => expect(render.mock.lastCall?.[1].theme).toBe('gold'));
  expect(render.mock.lastCall?.[1].size).toBe('3x4');
});

it('暖墨保留底纸透明度、墨线层次、朱红和边缘渐隐', () => {
  const sample = (r: number, g: number, b: number, edge = 1) => {
    const p = new Uint8ClampedArray([r, g, b, 255]);
    journal.warmEtching(p, 0, edge);
    return [...p];
  };
  expect(sample(249, 249, 250)[3]).toBe(0);
  expect(sample(0, 0, 0)).toEqual([48, 40, 32, 255]);
  expect(sample(136, 136, 136)).toEqual([48, 40, 32, 128]);
  expect(sample(235, 61, 24)).toEqual([217, 67, 38, 255]);
  expect(sample(235, 61, 24, 0)[3]).toBe(0);
  expect(sample(0, 0, 0, 0.5)[3]).toBe(128);
});

it('本地插画覆盖六个场景，每个场景三套插画，另有三张经典插画', () => {
  const all = journal.JOURNAL_STYLES;
  expect(all.filter(s => s.series === 'classic').map(s => s.name)).toEqual(['湖畔落日', '复古自行车', '小轮公路车']);
  expect(all).toHaveLength(21);
  expect(new Set(all.map(s => s.url)).size).toBe(all.length);
  for (const name of ['环湖骑行', '山地爬坡', '城市穿行', '滨海公路', '乡野田园', '森林穿越']) {
    const styles = all.filter(style => style.name === name);
    expect(styles.map(style => style.series)).toEqual(['etch', 'mini-etch', 'screen']);
    expect(styles.every(style => !!style.url)).toBe(true);
  }
});
