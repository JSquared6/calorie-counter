// How the service worker answers for the product list: kept parts first, and never an error in place of a part.
import fs from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const source = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const PART = 'https://example.github.io/calorie-counter/barcodes/07.txt';

/** The service worker, outside a browser. `answers` are what the network gives, in turn. */
function workerWith(answers) {
  const kept = new Map();
  const cache = {
    match: async (request) => kept.get(request.url)?.clone(),
    put: async (request, response) => void kept.set(request.url, response),
  };
  const context = vm.createContext({
    self: { addEventListener() {}, location: new URL(PART) },
    caches: { open: async () => cache },
    fetch: async () => answers.shift(),
    URL,
    Request,
    Response,
  });
  vm.runInContext(source, context);
  /** The status and the text of an answer for the part. */
  const ask = async () => {
    const response = await context.answerBarcodeFile(new Request(PART));
    const answer = [response.status, await response.text()];
    await new Promise((resolve) => setTimeout(resolve)); // keeping it goes on after the answer
    return answer;
  };
  return { ask, kept };
}

test('a part of the product list is kept once it was fetched', async () => {
  const { ask } = workerWith([new Response('products')]);
  expect(await ask()).toEqual([200, 'products']);
  expect(await ask()).toEqual([200, 'products']);
});

test('a failed answer is not kept, so the part is fetched again', async () => {
  const { ask, kept } = workerWith([
    new Response('not found', { status: 404 }),
    new Response('products'),
  ]);
  expect(await ask()).toEqual([404, 'not found']);
  expect(kept.size).toBe(0);
  expect(await ask()).toEqual([200, 'products']);
});
