// Counts 2025 NHTSA vehicle recalls that involve software. Patterns are pre-registered in docs/PROOF.md.
// Usage: node measure/nhtsa.mjs /path/to/FLAT_RCL_POST_2010.txt   (the file comes from static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip)
import fs from 'node:fs';
import readline from 'node:readline';
const file = process.argv[2] ?? '/tmp/nh/FLAT_RCL_POST_2010.txt';
const SOFT = /software|firmware/i;
const OTA = /over[- ]the[- ]air|\bOTA\b/i;
const PRIOR = /((previous|prior|earlier|recent|latest)\w*\s+(software|firmware)\s+(update|release|version))|((software|firmware)\s+(update|release)[^.]{0,80}(caused|resulted|introduced|led to))/i;
// Added after the first run, labelled post hoc in the output: the pre-registered third pattern found nothing.
const POSTHOC = /(error|defect|fault|issue|bug|flaw)[^.]{0,60}(over[- ]the[- ]air|\bOTA\b|software)\)?\s+(update|release)/i;
const camps = new Map();
const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'latin1' }) });
for await (const line of rl) {
  const f = line.split('\t'); const camp = f[1];
  if (!camp?.startsWith('25V') || f[10] !== 'V' || camps.has(camp)) continue;
  camps.set(camp, { camp, make: f[2], defect: f[19] ?? '', remedy: f[21] ?? '', date: f[15] });
}
const all = [...camps.values()];
const list = (re, field) => all.filter(c => re.test(c[field])).map(c => c.camp).sort();
const out = {
  source: 'NHTSA recall flat file FLAT_RCL_POST_2010.txt, vehicle recalls (type V), campaign numbers 25V',
  generatedBy: 'node measure/nhtsa.mjs', at: new Date().toISOString(),
  vehicleRecalls2025: all.length,
  softwareInDefect: { count: list(SOFT, 'defect').length, campaigns: list(SOFT, 'defect') },
  overTheAirRemedy: { count: list(OTA, 'remedy').length, campaigns: list(OTA, 'remedy') },
  earlierSoftwareChangeCausedIt: { count: list(PRIOR, 'defect').length, campaigns: list(PRIOR, 'defect') },
  postHocNotPreRegistered: { note: 'Written after the pre-registered third count returned zero, and after reading the Jeep recall text. It is shaped by what was seen. Reported separately and never as the headline.', count: list(POSTHOC, 'defect').length, campaigns: list(POSTHOC, 'defect') },
  patterns: { soft: SOFT.source, ota: OTA.source, prior: PRIOR.source },
};
fs.writeFileSync(new URL('./out/nhtsa.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify({ all: out.vehicleRecalls2025, soft: out.softwareInDefect.count, ota: out.overTheAirRemedy.count, prior: out.earlierSoftwareChangeCausedIt.count }));
console.log('post hoc:', out.postHocNotPreRegistered.count, out.postHocNotPreRegistered.campaigns.join(' '));
console.log('prior:', out.earlierSoftwareChangeCausedIt.campaigns.join(' '));
