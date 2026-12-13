import { describe, expect, it } from 'vitest';
import { fitLabel, type LabelFitInput } from '../src/render/labelFit';
import type { Rect } from '../src/render/layout';

const RECT: Rect = { x: 0, y: 0, w: 400, h: 300 };

function input(over: Partial<LabelFitInput> = {}): LabelFitInput {
  return {
    anchor: [200, 150],
    width: 100,
    height: 36,
    rect: RECT,
    segments: [],
    lineWidth: 6,
    placed: [],
    gap: 14,
    ...over,
  };
}

/** 贯穿整幅画布的水平线 */
function hline(y: number): number[][] {
  return [
    [0, y],
    [400, y],
  ];
}

/** 贯穿整幅画布的竖直线 */
function vline(x: number): number[][] {
  return [
    [x, 0],
    [x, 300],
  ];
}

describe('fitLabel', () => {
  it('四个方向依次试，先放右边', () => {
    expect(fitLabel(input())).toEqual({ x: 214, y: 132, w: 100, h: 36, scale: 1 });
  });

  it('右边出界就放左边', () => {
    expect(fitLabel(input({ anchor: [350, 150] }))).toMatchObject({ x: 236, y: 132, scale: 1 });
  });

  it('必须完全落在路线区域内，留 8px 内边距', () => {
    // 右边正好贴到 rect.w - 8
    expect(fitLabel(input({ anchor: [278, 150] }))).toMatchObject({ x: 292, scale: 1 });
    // 再往右 0.1px 就出界，改放左边
    const fit = fitLabel(input({ anchor: [278.1, 150] }));
    expect(fit?.scale).toBe(1);
    expect(fit?.x).toBeCloseTo(164.1, 6);
  });

  it('右边被轨迹挡住就放左边', () => {
    expect(fitLabel(input({ segments: [vline(250)] }))).toMatchObject({ x: 86, scale: 1 });
  });

  it('判交时把线宽的一半计入', () => {
    // 轨迹离标签右边缘 2px：线宽 6 时算相交，线宽 0 时不相交
    expect(fitLabel(input({ segments: [vline(316)], lineWidth: 6 }))).toMatchObject({ x: 86 });
    expect(fitLabel(input({ segments: [vline(316)], lineWidth: 0 }))).toMatchObject({ x: 214 });
  });

  it('不压已经放好的标签', () => {
    const placed = [{ x: 210, y: 130, w: 100, h: 36 }];
    expect(fitLabel(input({ placed }))).toMatchObject({ x: 86, scale: 1 });
  });

  it('四个正方向都被挡住时改放斜向', () => {
    // 四块已有标签各自压住一个正方向，但都避开四个斜向位置
    const placed = [
      { x: 250, y: 140, w: 40, h: 20 }, // 压右
      { x: 110, y: 140, w: 40, h: 20 }, // 压左
      { x: 190, y: 110, w: 20, h: 20 }, // 压上
      { x: 190, y: 170, w: 20, h: 20 }, // 压下
    ];
    expect(fitLabel(input({ placed }))).toEqual({ x: 214, y: 100, w: 100, h: 36, scale: 1 });
  });

  it('正方向放得下时不用斜向', () => {
    // 没有障碍时仍然是右，不是右上
    expect(fitLabel(input())).toMatchObject({ x: 214, y: 132 });
  });

  it('四个方向都放不下时把字号缩到 0.75 倍', () => {
    const fit = fitLabel(input({ segments: [hline(130), hline(195)] }));
    expect(fit).toMatchObject({ scale: 0.75, w: 75, h: 27 });
  });

  it('附近没有避开轨迹的位置时，允许文字盖在轨迹上', () => {
    const segments = [hline(120), hline(140), hline(160), hline(180)];
    expect(fitLabel(input({ segments }))).toEqual({ x: 214, y: 132, w: 100, h: 36, scale: 1, overTrack: true });
  });

  it('叠在轨迹上的方案仍需避开已有标签', () => {
    expect(fitLabel(input({ segments: [hline(140)], placed: [{ x: 0, y: 0, w: 400, h: 300 }] }))).toBeNull();
  });

  it('沿途标签的紧邻位置被轨迹挡住时，可以放到稍远的空白处', () => {
    const fit = fitLabel(input({ segments: [hline(120), hline(140), hline(160), hline(180)], allowExtraGap: true }));
    expect(fit).toEqual({ x: 150, y: 76, w: 100, h: 36, scale: 1 });
  });
});
