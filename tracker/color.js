// A track's colour: its category's, as in the library
import Sefaria from '../sefaria';
import { groupOfScope } from './structure';

const CATEGORY = { bavli: 'Talmud', yerushalmi: 'Talmud', mishnah: 'Mishnah', tanakh: 'Tanakh', rambam: 'Halakhah', halacha: 'Halakhah' };
const OF_LIMUD = [[/daily mishnah/i, 'Mishnah'], [/daf|yerushalmi/i, 'Talmud'], [/rambam|halakh|mishnah berurah|arukh/i, 'Halakhah'], [/tanya/i, 'Chasidut'], [/parash|tanakh|929|psalms|tehillim|mikra/i, 'Tanakh']];
export const trackColor = track => {
  const category = track.kind === 'yomi' ? (OF_LIMUD.find(([r]) => r.test(track.yomi)) || [])[1] : CATEGORY[groupOfScope(track.scope)] || (track.scope[0] && track.scope[0].cat && track.scope[0].cat[0] ? track.scope[0].cat[0].en : null);
  return Sefaria.palette.categoryColor(category || 'Other');
};
