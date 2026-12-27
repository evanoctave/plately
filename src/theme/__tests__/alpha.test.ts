import { alpha, palette, darkPalette } from '../index';

describe('alpha', () => {
  it('converts a 6-digit hex to rgba with the given opacity', () => {
    expect(alpha('#16A34A', 0.12)).toBe('rgba(22, 163, 74, 0.12)');
  });

  it('expands 3-digit hex', () => {
    expect(alpha('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
  });

  it('ignores an alpha channel on 8-digit hex', () => {
    expect(alpha('#16A34A80', 1)).toBe('rgba(22, 163, 74, 1)');
  });

  it('clamps opacity to [0, 1]', () => {
    expect(alpha('#000000', 2)).toBe('rgba(0, 0, 0, 1)');
    expect(alpha('#000000', -1)).toBe('rgba(0, 0, 0, 0)');
  });

  it('returns the input untouched when it is not hex', () => {
    expect(alpha('rgb(1, 2, 3)', 0.5)).toBe('rgb(1, 2, 3)');
  });
});

describe('palettes', () => {
  it('expose the same keys in light and dark', () => {
    expect(Object.keys(darkPalette).sort()).toEqual(Object.keys(palette).sort());
  });
});
