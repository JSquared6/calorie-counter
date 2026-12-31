// A small server that behaves like GitHub Pages: the app lives in a folder (/calorie-counter/), and anything that isn't
// there gets 404.html. `npm start` uses it, and so do the browser tests.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/** The app's folder. */
export const APP = path.resolve(import.meta.dirname, '..');

const notFoundPage = fs.readFileSync(path.join(APP, '404.html'));
/** The path the site lives under, such as `/calorie-counter/`. */
const SITE_PATH = String(notFoundPage).match(/url=(\/[^"]*)"/)[1];

/** @type {Record<string, string>} */
const CONTENT_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
};

/**
 * The app's file that an address stands for, or null.
 * @param {string} address
 */
function fileFor(address) {
  if (!address.startsWith(SITE_PATH)) return null;
  const file = path.join(APP, address.slice(SITE_PATH.length));
  if (!file.startsWith(APP)) return null;
  const page = address.endsWith('/') ? path.join(file, 'index.html') : file;
  return fs.existsSync(page) && fs.statSync(page).isFile() ? page : null;
}

/**
 * Starts the server, for this computer only.
 * @param {object} [options]
 * @param {number} [options.port] any free one when left out
 * @param {() => void} [options.onRequest] called for every request
 * @param {(name: string, contents: Buffer) => string | Buffer | null} [options.prepare] what to send for a file, or null
 *   to say that it isn't there. Without it, files are sent as they are.
 * @returns {Promise<{ address: string, close: () => void }>}
 */
export async function startServer({
  port = 0,
  onRequest = () => {},
  prepare = (_, contents) => contents,
} = {}) {
  const server = http.createServer((request, response) => {
    onRequest();
    const file = fileFor(decodeURIComponent(new URL(request.url, 'http://site').pathname));
    const name = file && path.relative(APP, file).replaceAll(path.sep, '/');
    const contents = file && prepare(name, fs.readFileSync(file));
    if (contents == null) {
      response.writeHead(404, { 'content-type': 'text/html' });
      response.end(notFoundPage);
      return;
    }
    response.writeHead(200, {
      'content-type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    response.end(contents);
  });
  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(undefined));
  });
  const { port: usedPort } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const address = `http://127.0.0.1:${usedPort}${SITE_PATH}`;
  return { address, close: () => server.close() };
}
