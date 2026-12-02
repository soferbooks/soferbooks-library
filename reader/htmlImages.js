'use strict';

import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useInternalRenderer } from 'react-native-render-html';
import { useGlobalState } from '../Hooks';

/**
 * Pictures in a text (owner, 2026-12-02: "get the app to support some form of images like the books that already have
 * vector files or the charts what we have in our editions"). Texts carry them as <img src="data:..."> - Pinot
 * HaMerkavah's 19 charts as SVG, Mishnah Berurah's and some Otzaria books' figures as PNG. react-native-render-html
 * draws a PNG/JPEG itself (React Native's Image), but Android's Image cannot draw an SVG: that one is drawn by
 * react-native-svg (MIT, in the app already for the logo), as wide as the text and in the chart's own proportions.
 * Parsed once per picture (useMemo), and only for the rows on screen (the list's own windowing): the 32-bit tablet.
 */

const SVG_DATA = /^data:image\/svg\+xml(;base64)?,/i;

/** The SVG markup of a data: URI, or null for any other picture */
export function svgOfDataUri(src) {
  if (typeof src !== 'string') { return null; }
  const m = SVG_DATA.exec(src.trim());
  if (!m) { return null; }
  const body = src.trim().slice(m[0].length);
  try {
    if (!m[1]) { return decodeURIComponent(body); }
    const bin = global.atob ? global.atob(body) : null;
    if (bin == null) { return null; }
    // (UTF-8: a chart's Hebrew labels)
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
  } catch (e) {
    return null;
  }
}

const num = v => (typeof v === 'string' ? parseFloat(v) : NaN);

/** An SVG's width / height (its viewBox, else its width and height), or null */
export function svgAspect(xml) {
  if (typeof xml !== 'string') { return null; }
  const head = xml.slice(0, 2000);
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(head);
  let w = vb ? num(vb[1]) : NaN;
  let h = vb ? num(vb[2]) : NaN;
  if (!(w > 0 && h > 0)) {
    w = num((/\swidth\s*=\s*["']([\d.]+)/i.exec(head) || [])[1]);
    h = num((/\sheight\s*=\s*["']([\d.]+)/i.exec(head) || [])[1]);
  }
  return w > 0 && h > 0 ? w / h : null;
}

/** react-native-render-html's renderer for <img>: an SVG by react-native-svg, any other picture as before */
export function ImgRenderer(props) {
  const { Renderer, rendererProps } = useInternalRenderer('img', props);
  const { themeStr } = useGlobalState();
  const src = props.tnode && props.tnode.attributes ? props.tnode.attributes.src : null;
  const svg = useMemo(() => {
    const xml = svgOfDataUri(src);
    return xml ? { xml, aspect: svgAspect(xml) || 1.5 } : null;
  }, [src]);
  if (!svg) { return <Renderer {...rendererProps} />; }
  // (drawn in black: a white card behind it on the dark theme)
  const dark = themeStr === 'black';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={(props.tnode.attributes && props.tnode.attributes.alt) || undefined}
      style={{ width: '100%', aspectRatio: svg.aspect, marginVertical: 8,
        ...(dark ? { backgroundColor: '#FFFFFF', borderRadius: 6, padding: 6 } : null) }}
    >
      <SvgXml xml={svg.xml} width="100%" height="100%" />
    </View>
  );
}

export const imageRenderers = { img: ImgRenderer };
