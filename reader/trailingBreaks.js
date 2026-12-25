'use strict';

/** A verse's Hebrew without the line breaks at its very end ("... {פ}<br>"): an empty line under it on its own row */
export const stripTrailingBreaks = html => (typeof html === 'string'
  ? html.replace(/(?:\s|&nbsp;| )*(?:<br\s*\/?>(?:\s|&nbsp;| )*)+$/i, '') : html);
