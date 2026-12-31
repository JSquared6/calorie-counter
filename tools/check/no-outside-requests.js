// The app asks no other website for anything: what people log stays on their phone.
import path from 'node:path';
import { exists, files, forEachCodeLine, isVendored, read } from './project-files.js';
import { expectNone, heading, warnAbout } from './report.js';

const ADDRESS = /https?:\/\/[^\s'"`)<>\\]+/g;

/** A name for a kind of XML, not an address anyone visits. */
const XML_NAME = /^https?:\/\/www\.w3\.org\//;

/** Code right before an address that makes the browser load it. Anywhere else, an address is only text or a link. */
const LOADS_WHAT_FOLLOWS = new RegExp(
  '(' +
    [
      String.raw`\bsrc\s*=`,
      String.raw`srcset\s*=`,
      String.raw`poster\s*=`,
      String.raw`\bdata\s*=`,
      String.raw`action\s*=`,
      String.raw`<link[^>]*href\s*=`,
      String.raw`fetch\(`,
      String.raw`import\s*\(?`,
      String.raw`\bfrom`,
      String.raw`url\(`,
      '@import',
      String.raw`\.open\(`,
      String.raw`(Worker|EventSource|WebSocket|sendBeacon|importScripts|register)\(`,
    ].join('|') +
    String.raw`)\s*['"\`(]?\s*$`,
  'i',
);

/** Files the welcome page uses that aren't there. */
function missingFromWelcomePage() {
  const missing = [];
  for (const file of files.welcomePage) {
    const references = read(file).matchAll(/(?:src|href)="([^"#]+)"|url\(([^)]+)\)/g);
    for (const [, attribute, cssUrl] of references) {
      const target = attribute || cssUrl;
      const isLocal = !/^(data:|https?:)/.test(target);
      if (isLocal && !exists(path.join(path.dirname(file), target))) {
        missing.push(`${file}: ${target}`);
      }
    }
  }
  return missing;
}

/** The app loads nothing from other sites. A link that is only shown needs a `check:allow` comment. */
export function checkNoOutsideRequests() {
  heading('Privacy: nothing is loaded from another site');
  /** @type {string[]} */
  const loaded = [];
  /** @type {string[]} */
  const mentioned = [];
  /** @type {string[]} */
  const vendored = [];
  forEachCodeLine((line, file, number) => {
    for (const match of line.matchAll(ADDRESS)) {
      if (XML_NAME.test(match[0])) continue;
      const place = `${file}:${number} ${match[0]}`;
      if (isVendored(file)) vendored.push(place);
      else if (LOADS_WHAT_FOLLOWS.test(line.slice(0, match.index))) loaded.push(place);
      else mentioned.push(place);
    }
  });
  expectNone(loaded, {
    good: 'nothing is loaded from another site',
    bad: 'loaded from another site (copy it into the app instead)',
  });
  warnAbout(mentioned, 'addresses in text or links (mark the line check:allow if that is meant)');
  warnAbout(vendored.slice(0, 5), 'addresses in vendor/ (the security policy blocks them anyway)');
  expectNone(missingFromWelcomePage(), {
    good: 'every file the welcome page uses exists',
    bad: 'the welcome page points at files that are not there',
  });
}
