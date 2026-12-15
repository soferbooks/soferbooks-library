'use strict';
/**
 * The open commentary's numbers as they are drawn on the phone (reader/noteMarks.js): in the passage, a
 * small raised letter after its word, as a footnote's, and the same letter before the note. A tap on it:
 * reader/markAtPoint.js. Raised by the font NoteNumbers, whose letters are themselves small and high
 * (tools/fonts/make_note_numbers.py): React Native cannot raise a piece of text in a line.
 * (drawn as a Text of its own: the HTML renderer puts the reader's text colour over a tag's own)
 */
import React from 'react';
import { Text } from 'react-native';
import { useGlobalState } from '../Hooks';
import { NARROW } from './markAtPoint';    // (a narrow space that no line is broken at)

const textOf = node => (typeof node.data === 'string' ? node.data : (node.children || []).map(textOf).join(''));

export const NoteMark = ({ tnode, size }) => {
  const { theme } = useGlobalState();
  const inText = tnode.hasClass('noteNumber');
  const text = textOf(tnode);
  return (
    <Text
      style={[inText ? { fontFamily: 'NoteNumbers', fontSize: size, fontWeight: 'normal', fontStyle: 'normal' }
        : { fontSize: size * 0.85, fontWeight: 'bold' }, theme.noteNumber]}
    >
      {inText ? `${NARROW}${text}${NARROW}` : text}
    </Text>
  );
};

export const isNoteMark = tnode => !!tnode && (tnode.hasClass('noteNumber') || tnode.hasClass('noteLabel'));
