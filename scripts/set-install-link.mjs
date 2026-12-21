// Puts the real install and film links where the docs hold placeholders. Usage: node scripts/set-install-link.mjs <installUrl> [filmUrl]
import fs from 'node:fs';
const [install, film] = process.argv.slice(2);
if (!install?.startsWith('https://developer.atlassian.com/console/install/')) { console.error('First argument must be the installation link from the developer console.'); process.exit(1); }
for (const f of ['README.md', 'docs/JUDGE.md', 'docs/SUBMISSION_DEVPOST.md', 'web/src/main.tsx']) {
  let s = fs.readFileSync(f, 'utf8'); s = s.replaceAll('__INSTALL_LINK__', install); if (film) s = s.replaceAll('__FILM_LINK__', film); fs.writeFileSync(f, s);
}
console.log('links set');
