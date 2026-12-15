// Are Google Play and the App Store on the same version? (owner, 2026-12-15: "make sure they always stay aligned")
//   node scripts/store-versions.mjs play     Play's live version, as JSON (google-play-scraper, MIT; installed by the
//                                            workflow, apart from the step that has Apple's key)
//   node scripts/store-versions.mjs check play.json
// Exits 1 when someone has to do something: the live versions differ for more than GRACE_DAYS (Apple's review takes
// a few), or Apple rejected a version, or approved one that waits to be released. Only reads; changes no store.
// Without App Store Connect's key (APP_STORE_CONNECT_API_*) only the public versions are compared.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const APP_ID = 'com.soferbooks.library';
const GRACE_DAYS = 5;
const REJECTED = ['REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY', 'DEVELOPER_REJECTED'];
const DAY = 24 * 60 * 60 * 1000;

const compareVersions = (a, b) => {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) { return (x[i] || 0) - (y[i] || 0); }
  }
  return 0;
};

// play, apple: { version, updated (ms) }; waiting: Apple's versions not live yet, [{ version, state }]
export const judge = ({ play, apple, waiting = [], now = Date.now() }) => {
  const lines = [], problems = [];
  lines.push(`Google Play: ${play.version}`, `App Store:   ${apple.version}`);
  for (const w of waiting) {
    lines.push(`App Store, not live yet: ${w.version} (${w.state})`);
    if (REJECTED.includes(w.state)) { problems.push(`Apple did not accept ${w.version} (${w.state}): see App Store Connect.`); }
    if (w.state === 'PENDING_DEVELOPER_RELEASE') { problems.push(`Apple approved ${w.version}: it waits for "Release this version" in App Store Connect.`); }
  }
  const diff = compareVersions(play.version, apple.version);
  if (diff) {
    const [ahead, behind, since] = diff > 0 ? ['Google Play', 'the App Store', play.updated] : ['the App Store', 'Google Play', apple.updated];
    const days = Math.floor((now - since) / DAY);
    const text = `${ahead} is ahead of ${behind}, for ${days} day${days === 1 ? '' : 's'}.`;
    if (days > GRACE_DAYS) { problems.push(text); } else { lines.push(text + ` (Not yet a problem: up to ${GRACE_DAYS} days.)`); }
  } else {
    lines.push('Both stores have the same version.');
  }
  return { lines, problems };
};

const getJson = async (url, headers) => {
  const res = await fetch(url, { headers });
  if (!res.ok) { throw new Error(`${new URL(url).host} answered ${res.status}`); }
  return res.json();
};

const appleLive = async () => {
  const app = (await getJson(`https://itunes.apple.com/lookup?bundleId=${APP_ID}&country=us&t=${Date.now()}`)).results[0];
  if (!app) { throw new Error('the app is not in the App Store'); }
  return { version: app.version, updated: Date.parse(app.currentVersionReleaseDate) };
};

const appleWaiting = async () => {
  const { APP_STORE_CONNECT_API_KEY_ID: kid, APP_STORE_CONNECT_API_ISSUER_ID: iss, APP_STORE_CONNECT_API_KEY_BASE64: key } = process.env;
  if (!(kid && iss && key)) { console.log("(no App Store Connect key here: Apple's review is not checked)"); return []; }
  const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: 'ES256', kid, typ: 'JWT' })}.${part({ iss, iat, exp: iat + 600, aud: 'appstoreconnect-v1' })}`;
  const signature = sign('sha256', Buffer.from(body), {
    key: createPrivateKey(Buffer.from(key, 'base64')), dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  const headers = { Authorization: `Bearer ${body}.${signature}` };
  const api = 'https://api.appstoreconnect.apple.com/v1';
  const app = (await getJson(`${api}/apps?filter[bundleId]=${APP_ID}`, headers)).data[0];
  const { data } = await getJson(`${api}/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`, headers);
  return data.map(({ attributes: a }) => ({ version: a.versionString, state: a.appStoreState }))
    .filter(v => !['READY_FOR_SALE', 'REPLACED_WITH_NEW_VERSION'].includes(v.state));
};

const main = async ([command, file]) => {
  if (command === 'play') {
    const { default: gplay } = await import('google-play-scraper');
    const app = await gplay.app({ appId: APP_ID, country: 'us', lang: 'en' });
    console.log(JSON.stringify({ version: app.version, updated: app.updated }));
    return;
  }
  const play = JSON.parse(readFileSync(file, 'utf8'));
  if (!/^\d+(\.\d+)+$/.test(play.version)) { throw new Error(`Play's version could not be read: ${play.version}`); }
  const { lines, problems } = judge({ play, apple: await appleLive(), waiting: await appleWaiting() });
  console.log(lines.join('\n'));
  problems.forEach(p => console.log(`::error::${p}`));
  if (problems.length) { process.exitCode = 1; }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { await main(process.argv.slice(2)); }
