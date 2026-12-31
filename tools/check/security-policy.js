// Every page has a strict Content-Security-Policy, and nothing in the code that such a policy would block.
import { files, forEachCodeLine, isVendored, read } from './project-files.js';
import { expectNone, fail, heading, pass, warnAbout } from './report.js';

const INLINE_CODE = new RegExp(
  [
    String.raw`\sstyle="`,
    String.raw`<style[\s>]`,
    String.raw`\son[a-z]+="`,
    '<script>',
    String.raw`<script(?![^>]*\ssrc=)[^>]*>\s*\S`,
    String.raw`\beval\(`,
    String.raw`new Function\(`,
  ].join('|'),
);

/**
 * What a page's security policy leaves open.
 * @param {string} policy
 */
function weaknessesOf(policy) {
  const weaknesses = [];
  if (!policy.includes("default-src 'self'")) weaknesses.push("default-src isn't 'self'");
  if (!policy.includes("object-src 'none'")) weaknesses.push("no object-src 'none'");
  if (/'unsafe-inline'|'unsafe-eval'/.test(policy)) weaknesses.push('allows inline code or eval');
  if (/https?:|\s\*[\s;]|\*\./.test(policy)) weaknesses.push('allows another site');
  return weaknesses;
}

/**
 * Checks the security policy of one page.
 * @param {string} page
 */
function checkPolicyOf(page) {
  const [, policy] =
    read(page).match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i) || [];
  if (!policy) return fail(`${page}: no Content-Security-Policy`);
  const weaknesses = weaknessesOf(policy);
  return weaknesses.length ? fail(`${page}: ${weaknesses.join('; ')}`) : pass(`${page}: strict`);
}

/** Every page has a strict policy, and none has inline styles or scripts, which the policy would block. */
export function checkSecurityPolicy() {
  heading('Security policy: strict on every page, and nothing inline');
  files.pages.forEach(checkPolicyOf);
  /** @type {string[]} */
  const inline = [];
  /** @type {string[]} */
  const vendored = [];
  forEachCodeLine((line, file, number) => {
    if (file.endsWith('.css') || !INLINE_CODE.test(line)) return;
    const places = isVendored(file) ? vendored : inline;
    places.push(`${file}:${number} ${line.trim().slice(0, 100)}`);
  });
  expectNone(inline, {
    good: 'no inline styles, scripts or handlers',
    bad: 'inline styles, scripts or handlers (the policy blocks them)',
  });
  warnAbout(vendored, 'inline code in vendor/ (fine as long as it never runs)');
}
