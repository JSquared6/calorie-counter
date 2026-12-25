// The release gate: every check must pass before a version goes live.   npm run gate
// Quick by default (about a minute). npm run gate -- --full adds the deep fuzz, a 2,000-person Monte Carlo and a 10-minute soak.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const full = process.argv.includes('--full'), read = f => fs.readFileSync(f, 'utf8'), rows = [];
const run = (name, cmd, env = {}) => new Promise(res => { const t = Date.now(), p = spawn(cmd, { shell: true, env: { ...process.env, ...env } }); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', c => { rows.push([name, c === 0, `${((Date.now() - t) / 1000).toFixed(0)} s`]); if (c) console.log(`\n--- ${name} ---\n${out.split('\n').slice(-40).join('\n')}`); res(); }); });
const v = read('js/core.js').match(/APP_VERSION = '([^']+)'/)[1];
rows.push([`changelog has an entry for v${v}`, read('CHANGELOG.md').includes(`## v${v}`), '']);
rows.push(['no debug leftovers in the app', !fs.readdirSync('js').some(f => f !== 'foods-data.js' && /console\.log|debugger|\bTODO\b|\bFIXME\b/.test(read('js/' + f))), '']);
await Promise.all([run('guardrails: offline files, security policy, versions', 'npm run -s check'), run('unit and screen tests', 'npm test --silent'), run('Monte Carlo: targets stay safe', `node tests/montecarlo.mjs ${full ? 2000 : 200} 26`), run('smoke test in a real browser, offline', 'npm run -s e2e')]);
await run('speed with five years of data', 'node tests/e2e/perf.cjs');   // alone, so nothing else slows it down
await Promise.all([run('fuzzing', 'npm run -s fuzz', { FUZZ_WORKERS: '3', FUZZ_SCALE: full ? '1' : '0.1' }), run('soak test', `node tests/e2e/soak.cjs ${full ? 10 : 0.4}`)]);
console.log(''); rows.forEach(([n, ok, t]) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${t ? `  (${t})` : ''}`));
const bad = rows.filter(r => !r[1]).length; console.log(bad ? `\nGATE CLOSED: ${bad} of ${rows.length} failed. Don't release v${v}.` : `\nGATE OPEN: all ${rows.length} checks passed for v${v}.`); process.exit(bad ? 1 : 0);
