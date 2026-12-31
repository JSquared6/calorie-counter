// Runs the app on this computer, to try a change.   npm start
//
// The service worker is left out, because it would keep showing the files from before the change. To try the app the way
// phones get it, offline and with updates:   npm start -- --offline
import { startServer } from './server.js';

const PORT = 8080;
const withServiceWorker = process.argv.includes('--offline');

const { address } = await startServer({
  port: PORT,
  prepare: (name, contents) => (name === 'sw.js' && !withServiceWorker ? null : contents),
});
console.log(`The app is at ${address}   (Ctrl+C stops it)`);
if (withServiceWorker) {
  console.log(
    'With the service worker: after a change, raise VERSION in sw.js or clear the site data.',
  );
}
