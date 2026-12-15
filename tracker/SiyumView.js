// What could be finished by a date the person picks (no date is offered: owner, 2026-12-15, "dont have preset dates
// for planning a siyum") - but a yahrzeit they entered themselves is.
import React, { useState } from 'react';
import { View } from 'react-native';
import strings from '../LocalizedStrings';
import { T, Title, Row, Item, Button, s } from './ui';
import { WhenPicker } from './WhenPicker';
import { siyumPlan, trackOf } from './model';
import { goalDay, validIso } from './dates';
import { lang, trackName, unitWord } from './text';

const MOST = 60;
export const SiyumView = ({ state, today, onGoal }) => {
  const memory = (state.tracks.find(t => t.memory && t.memory.h) || {}).memory;
  const [when, setWhen] = useState(null);
  const day = when && (when.h || validIso(when.g)) ? goalDay(when, today) : null;
  const plan = day && day >= today ? siyumPlan(state, day, today) : [];
  return (
    <>
      <Title>{strings.tracker.plan_siyum}</Title>
      <T quiet style={{ marginVertical: 8 }}>{strings.tracker.plan_siyum_about}</T>
      <WhenPicker value={when} onChange={setWhen} today={today} memory={memory} presets={false} />
      <View style={{ height: 12 }} />
      {plan.slice(0, MOST).map(p => (
        <Item key={p.track + p.book}>
          <Row>
            <View style={s.grow}>
              <T bold>{strings.formatString(strings.tracker.siyum_left, { name: lang(p.title), n: p.left, units: unitWord(p.measure, p.left) })}</T>
              <T size={14} quiet>{strings.formatString(strings.tracker.a_day, { n: p.perDay, units: unitWord(p.measure, p.perDay) })}</T>
              <T size={14} quiet>{trackName(trackOf(state, p.track))}</T>
            </View>
            <Button small text={strings.tracker.set_goal} onPress={() => onGoal(p, when)} />
          </Row>
        </Item>
      ))}
    </>
  );
};
