// The backup: a file for another phone, Excel, and reading either in - or a person's own spreadsheet
import React, { useState } from 'react';
import { Alert } from 'react-native';
import strings, { isolate } from '../LocalizedStrings';
import { T, Title, Item, Button, Choice, Field, Heading } from './ui';
import { change } from './useTracker';
import { mergeTracks, pickFile, readGoogleSheet, sameAsHere, shareBackup, shareExcel } from './transfer';
import { emptyState, newTrack } from './model';
import { chokMissingScope } from './chokMissing';
import { EVENTS } from './dates';
import { countText, groupName } from './text';

const failed = e => { console.log('tracker: file', e); Alert.alert(strings.tracker.backup, strings.tracker.file_failed); };

export const BackupView = ({ state, today, onSheet }) => {
  const [file, setFile] = useState(null);
  const [group, setGroup] = useState(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  const readTracks = (tracks, unread = []) => {
    const put = all => change(now => (all ? { ...emptyState(), tracks } : mergeTracks(now, tracks)));
    const replace = () => Alert.alert(strings.tracker.replace, strings.tracker.replace_confirm, [
      { text: strings.common.cancel, style: 'cancel' }, { text: strings.tracker.replace, style: 'destructive', onPress: () => put(true) }]);
    Alert.alert(strings.tracker.read_file, [strings.formatString(strings.tracker.file_saved_learning, { n: tracks.length }), unread.length ? strings.formatString(strings.tracker.sheet_unread, { names: unread.slice(0, 12).join(', ') }) : ''].filter(Boolean).join('\n\n'), [
      { text: strings.common.cancel, style: 'cancel' },
      ...(state.tracks.length ? [{ text: strings.tracker.replace, onPress: replace }] : []),
      { text: strings.tracker.combine, onPress: () => put(false) },
    ]);
  };
  const open = async read => {
    setBusy(true);
    try {
      const got = await read();
      if (!got) { return; }
      if (got.wrongLink || got.locked) { Alert.alert(strings.tracker.google_title, got.locked ? strings.tracker.google_locked : strings.tracker.google_wrong_link); return; }
      if (got.unknown) { Alert.alert(strings.tracker.read_file, strings.tracker.file_unknown); return; }
      if (got.tracks) { readTracks(got.table ? sameAsHere(state, got.tracks) : got.tracks, got.unread); return; }
      setGroup(null);
      setFile(got);
    } catch (e) { failed(e); } finally { setBusy(false); }
  };

  const sheets = !file ? [] : group ? file.again(group) : file.sheets;
  const add = x => {
    // (the perakim Chok does not have are begun again every year, by erev Rosh Hashana)
    const chok = x.group === 'mishnah' && JSON.stringify(x.scope) === JSON.stringify(chokMissingScope());
    // (straight to its list: it says all that the form would ask)
    onSheet({
      unit: x.unit, scope: x.scope,
      ...(chok ? { name: strings.tracker.chok_name, goal: { when: { h: EVENTS.erev_rosh_hashana } }, yearly: true } : {}),
    }, { done: x.done });
  };
  // (what was found has the page to itself: under the rest, its "Add" was below the screen's edge)
  if (file) {
    return (
      <>
        <Title>{file.name || strings.tracker.google_title}</Title>
        <T quiet style={{ marginTop: 14 }}>{strings.tracker.sheet_is}</T>
        <Choice value={group || file.sheets[0].group} onChange={setGroup} options={['bavli', 'mishnah'].map(g => ({ value: g, text: groupName(g) }))} />
        {sheets.map(x => (
          <Item key={x.name}>
            <T>{strings.formatString(strings.tracker.sheet_found, { name: isolate(x.name), total: countText(newTrack({ unit: x.unit, scope: x.scope }, today), undefined, true), done: x.done.length })}</T>
            {x.unread.length ? <T size={14} quiet>{strings.formatString(strings.tracker.sheet_unread, { names: x.unread.join(', ') })}</T> : null}
            <Button main text={strings.tracker.add_these} onPress={() => add(x)} />
          </Item>
        ))}
        <Button text={strings.common.cancel} onPress={() => setFile(null)} />
      </>
    );
  }
  return (
    <>
      <Title>{strings.tracker.backup}</Title>
      <T quiet style={{ marginVertical: 10 }}>{strings.tracker.backup_about}</T>
      <Heading>{strings.tracker.export_title}</Heading>
      <Button main text={strings.tracker.save_excel} disabled={!state.tracks.length} onPress={() => shareExcel(state, today).catch(failed)} />
      <T size={14} quiet>{strings.tracker.save_excel_about}</T>
      <Button text={strings.tracker.save_file} disabled={!state.tracks.length} onPress={() => shareBackup(state, today).catch(failed)} />
      <T size={14} quiet>{strings.tracker.save_file_about}</T>
      <Heading>{strings.tracker.import_title}</Heading>
      <Button text={strings.tracker.read_file} disabled={busy} onPress={() => open(() => pickFile(today))} />
      <T style={{ marginTop: 10 }}>{strings.tracker.google_title}</T>
      <Field value={link} onChange={setLink} placeholder={strings.tracker.google_placeholder} />
      <T size={14} quiet>{strings.tracker.google_about}</T>
      <Button text={busy ? strings.tracker.reading : strings.tracker.google_read} disabled={busy || !link.trim()} onPress={() => open(() => readGoogleSheet(link, today))} />
    </>
  );
};
