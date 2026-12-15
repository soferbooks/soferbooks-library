// A day to finish by, or a yahrzeit: by the Hebrew date or the English one
import React, { useState } from 'react';
import { View } from 'react-native';
import strings from '../LocalizedStrings';
import { T, Chip, Choice, Field, Stepper, Wrap } from './ui';
import { EVENTS, MONTHS, dayOfYear, goalDay, validIso } from './dates';
import { heNum } from './structure';
import { dayText, isHeb, lang } from './text';

const EVENT_IDS = { erev_rosh_hashana: 'tracker.event_erev_rosh_hashana', erev_pesach: 'tracker.event_erev_pesach', shavuos: 'tracker.event_shavuos', simchas_torah: 'tracker.event_simchas_torah' };
const same = (a, b) => !!a && !!b && a.d === b.d && a.m === b.m;

export const HebrewDatePicker = ({ value, onChange }) => {
  const h = value || { d: 1, m: 'Tishrei' };
  const step = n => onChange({ ...h, d: ((h.d - 1 + n + 30) % 30) + 1 });
  return (
    <View>
      <Stepper text={isHeb() ? heNum(h.d) : String(h.d)} onLess={() => step(-1)} onMore={() => step(1)} />
      <Wrap>{MONTHS.map(m => <Chip key={m.en} text={lang(m)} on={!!value && h.m === m.en} onPress={() => onChange({ ...h, m: m.en })} />)}</Wrap>
    </View>
  );
};

/** `value`: {h: {d, m}} or {g: '2027-05-31'}; `memory`: a yahrzeit to offer; `presets`: offer erev Pesach and the like */
export const WhenPicker = ({ value, onChange, today, memory, presets = true }) => {
  const [typed, setTyped] = useState((value && value.g) || '');
  const english = !!value && value.g !== undefined;
  const end = value && (value.h || validIso(value.g)) ? goalDay(value, today) : null;
  return (
    <View>
      <Choice value={english} options={[{ value: false, text: strings.tracker.hebrew_date }, { value: true, text: strings.tracker.english_date }]}
        onChange={e => onChange(e ? { g: typed } : presets ? { h: EVENTS.erev_rosh_hashana } : null)} />
      {english ? <Field value={typed} placeholder="2027-05-31" onChange={t => { setTyped(t); onChange({ g: t.trim() }); }} /> : (
        <>
          {presets || (memory && memory.h) ? <Wrap>
            {memory && memory.h ? <Chip text={`${strings.tracker.by_yahrzeit}: ${lang(dayOfYear(memory.h))}`} on={same(value && value.h, memory.h)} onPress={() => onChange({ h: memory.h })} /> : null}
            {presets && Object.keys(EVENTS).map(k => <Chip key={k} text={strings.getString(EVENT_IDS[k])} on={same(value && value.h, EVENTS[k])} onPress={() => onChange({ h: EVENTS[k] })} />)}
          </Wrap> : null}
          <HebrewDatePicker value={value && value.h} onChange={h => onChange({ h })} />
        </>
      )}
      {end ? <T quiet>{dayText(end)}</T> : null}
    </View>
  );
};
