import { svgOfDataUri, svgAspect } from '../reader/htmlImages';

// Owner, 2026-12-02: pictures in the texts - our editions' charts (SVG) and other books' figures.

const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const CHART = '<svg viewBox="0 0 324 206.945888" width="324pt" height="206.945888pt" xmlns="http://www.w3.org/2000/svg"><text x="10" y="20">כתר</text></svg>';

describe('pictures in a text', () => {
  beforeAll(() => { if (!global.atob) { global.atob = s => Buffer.from(s, 'base64').toString('binary'); } });

  test('an SVG data URI (base64, as Pinot HaMerkavah\'s charts are) gives its markup, Hebrew labels and all', () => {
    expect(svgOfDataUri(`data:image/svg+xml;base64,${b64(CHART)}`)).toBe(CHART);
  });
  test('an SVG data URI written out (not base64) too', () => {
    expect(svgOfDataUri(`data:image/svg+xml,${encodeURIComponent(CHART)}`)).toBe(CHART);
  });
  test('any other picture is left to the HTML renderer', () => {
    expect(svgOfDataUri('data:image/png;base64,iVBORw0KGgo=')).toBeNull();
    expect(svgOfDataUri('https://example.org/a.svg')).toBeNull();
    expect(svgOfDataUri(undefined)).toBeNull();
  });
  test('its proportions: the viewBox, else width and height', () => {
    expect(svgAspect(CHART)).toBeCloseTo(324 / 206.945888, 5);
    expect(svgAspect('<svg width="200" height="100"></svg>')).toBe(2);
    expect(svgAspect('<svg></svg>')).toBeNull();
  });
});
