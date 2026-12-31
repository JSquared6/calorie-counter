// Reading a barcode from the live camera: when an answer is believed, and what happens when it takes long.
import { describe, expect, test } from 'vitest';
import { sleep } from './harness.js';
import { ready } from './app-driver.js';

const LONG_CODE = '3017620422003';
const SHORT_CODE = '96385074';

/**
 * A scan of a pretend camera of 100 × 100. `seen` says what the readers see now, and `time` is the clock in ms: both can
 * be changed between pictures. `take()` reads one picture.
 */
async function scanWith(seen = {}) {
  const app = await ready();
  app.run(() => {
    window.seen = {};
    window.told = { found: [], hints: [], details: 0, failed: 0 };
    window.time = 0;
    performance.now = () => window.time;
    cropMiddle = () => ({ width: 100, height: 100 });
    turnHalfway = (picture) => picture;
    phoneReader = async () => null;
    readWithPhone = async () => window.seen.phone ?? '';
    readWithZxing = async () => {
      if (window.seen.zxingFails) throw new Error('made up by the test');
      return window.seen.zxing ?? '';
    };
    readBentCode = async () => {
      window.askedForBent = true;
      const { bent = null, bentTakes = 0 } = window.seen;
      window.time += bentTakes;
      return bent;
    };
    readPhoto = async () => window.seen.still ?? '';
    window.ImageCapture = class {
      /** Counts, and gives nothing: `readPhoto` stands for what is in it. */
      takePhoto() {
        window.stills = (window.stills ?? 0) + 1;
        return Promise.resolve('photo');
      }
    };
    window.scan = new LiveScan({
      video: { videoWidth: 100, videoHeight: 100 },
      box: { clientWidth: 100, clientHeight: 100 },
      track: {},
      onFound: (code) => window.told.found.push(code),
      onHint: (hint) => window.told.hints.push(hint),
      onDetails: () => window.told.details++,
      onFailed: () => window.told.failed++,
    });
    // The next picture waits for the test.
    window.setTimeout = () => 0;
  });
  /** Reads one picture at a moment. Changes to what is seen stay for the ones after it. */
  const take = async (time, changes = {}) => {
    app.run(
      (now, more) => {
        window.time = now;
        Object.assign(window.seen, more);
        window.scan.readNext();
      },
      time,
      changes,
    );
    await sleep(10);
    return app.w.told;
  };
  app.run((given) => Object.assign(window.seen, given), seen);
  return { app, take };
}

describe('what is believed', () => {
  test('a long code after one picture, a short one after two that agree', async () => {
    const long = await scanWith({ phone: LONG_CODE });
    expect((await long.take(0)).found).toEqual([LONG_CODE]);
    const short = await scanWith({ zxing: SHORT_CODE });
    expect((await short.take(0)).found).toEqual([]);
    expect((await short.take(1, { zxing: '12345670' })).found).toEqual([]);
    expect((await short.take(2, { zxing: SHORT_CODE })).found).toEqual([]);
    expect((await short.take(3)).found).toEqual([SHORT_CODE]);
  });

  test('the reader for bent codes helps after half a second, and is believed when sure or seen twice', async () => {
    const middle = { code: LONG_CODE, x: 50, y: 50 };
    const sure = await scanWith({ bent: { ...middle, sure: true } });
    await sure.take(500);
    expect(sure.app.w.askedForBent).toBe(undefined);
    expect((await sure.take(501)).found).toEqual([LONG_CODE]);
    const unsure = await scanWith({ bent: middle });
    expect((await unsure.take(600)).found).toEqual([]);
    expect((await unsure.take(700)).found).toEqual([LONG_CODE]);
  });

  test('a bent code far from the middle, or read too long ago, doesn’t count', async () => {
    const sure = { code: LONG_CODE, sure: true, y: 50 };
    const { take } = await scanWith({ bent: { ...sure, x: 86 } });
    expect((await take(600)).found).toEqual([]);
    expect((await take(700, { bent: { ...sure, x: 50 }, bentTakes: 1501 })).found).toEqual([]);
    expect((await take(2300, { bent: { ...sure, x: 85 }, bentTakes: 1500 })).found).toEqual([
      LONG_CODE,
    ]);
  });
});

describe('when it takes long', () => {
  test('a full-size photo is taken after 1.5 seconds, and every 3 seconds from then', async () => {
    const { app, take } = await scanWith();
    await take(1500);
    expect(app.w.stills).toBe(undefined);
    await take(1501);
    await take(4501);
    expect(app.w.stills).toBe(1);
    await take(4502, { still: LONG_CODE });
    expect(app.w.stills).toBe(2);
    expect(app.w.told.found).toEqual([LONG_CODE]);
  });

  test('advice comes after 6 seconds, and other advice after 14, with what the camera is doing', async () => {
    const { take } = await scanWith();
    expect((await take(6000)).hints).toEqual([]);
    expect((await take(6001)).hints).toEqual([expect.stringMatching(/Hold it still/)]);
    expect((await take(14000)).details).toBe(0);
    const { hints, details } = await take(14001);
    expect(hints.at(-1)).toMatch(/photo can work better/);
    expect(details).toBe(1);
  });

  test('a reader that breaks ends the scan, unless the phone has one of its own', async () => {
    const alone = await scanWith({ zxingFails: true });
    expect((await alone.take(0)).failed).toBe(1);
    const helped = await scanWith({ zxingFails: true });
    helped.app.run(() => {
      phoneReader = async () => ({});
    });
    expect((await helped.take(0)).failed).toBe(0);
    expect((await helped.take(1, { phone: LONG_CODE })).found).toEqual([LONG_CODE]);
  });

  test('a scan that was stopped, or a page that is hidden, reads nothing', async () => {
    const { app, take } = await scanWith({ phone: LONG_CODE });
    Object.defineProperty(app.w.document, 'hidden', { configurable: true, value: true });
    expect((await take(0)).found).toEqual([]);
    Object.defineProperty(app.w.document, 'hidden', { configurable: true, value: false });
    app.get('window.scan.stop()');
    expect((await take(1)).found).toEqual([]);
  });
});

describe('reading a photo', () => {
  /**
   * What is read from a photo of 2,000 × 1,500, where each reader answers by the size it is given. A reader that isn't
   * named sees nothing.
   */
  const readWith = async (answers) => {
    const app = await ready();
    app.run((given) => {
      window.asked = [];
      window.createImageBitmap = async () => ({
        width: 2000,
        height: 1500,
        close: () => (window.isClosed = true),
      });
      cropMiddle = (photo, size, shape, side) => ({ side });
      turnHalfway = ({ side }) => ({ side: `${side} turned` });
      readWithPhone = async () => '';
      readWithZxing = async ({ side }) => {
        window.asked.push(side);
        if (given.breaks) throw new Error('made up by the test');
        return given.straight?.[side] ?? '';
      };
      readBentCode = async ({ side }) => given.bent?.[side] ?? null;
      readPhoto('photo', 1).then(
        (code) => (window.code = code),
        () => (window.hasFailed = true),
      );
    }, answers);
    await sleep(20);
    const { code, asked, isClosed, hasFailed } = app.w;
    expect(isClosed).toBe(true);
    return { code, asked, hasFailed };
  };

  test('it is tried straight, at a slant, and once more in a smaller size', async () => {
    expect(await readWith({ straight: { 2600: LONG_CODE } })).toMatchObject({
      code: LONG_CODE,
      asked: [2600],
    });
    const { code, asked } = await readWith({ straight: { '1200 turned': LONG_CODE } });
    expect(code).toBe(LONG_CODE);
    expect(asked).toEqual([2600, '2600 turned', 1200, '1200 turned']);
  });

  test('a bent code counts when it is sure, or the same at two sizes', async () => {
    const seen = { code: LONG_CODE };
    /** What is read when the reader for bent codes gives these answers. */
    const codeFor = async (first, second) =>
      (await readWith({ bent: { 1000: first, 1500: second } })).code;
    expect(await codeFor({ ...seen, sure: true }, null)).toBe(LONG_CODE);
    expect(await codeFor(null, { ...seen, sure: true })).toBe(LONG_CODE);
    expect(await codeFor(seen, seen)).toBe(LONG_CODE);
    expect(await codeFor(seen, { code: '4006381333931' })).toBe('');
    expect(await codeFor(null, seen)).toBe('');
    expect(await codeFor(seen, null)).toBe('');
  });

  test('a reader that breaks is told only when the other one finds nothing either', async () => {
    expect(await readWith({ breaks: true })).toMatchObject({ hasFailed: true });
    const bent = { 1000: { code: LONG_CODE, sure: true } };
    expect(await readWith({ breaks: true, bent })).toMatchObject({ code: LONG_CODE });
  });

  test('of several codes the one nearest the middle counts, and one that can’t be read never does', async () => {
    const app = await ready();
    const code = app.run(() =>
      codeNearestMiddle(
        [
          { code: 'left', x: 10, y: 50 },
          { code: '', x: 100, y: 50 },
          { code: 'near', x: 120, y: 60 },
          { code: 'below', x: 100, y: 99 },
        ],
        { width: 200, height: 100 },
      ),
    );
    expect(code).toBe('near');
  });
});

describe('opening the camera', () => {
  const WIDE = { deviceId: 'wide', label: 'camera2 2, facing back', focusMode: ['manual'] };
  const MAIN = { deviceId: 'main', label: 'camera2 0, facing back', focusMode: ['continuous'] };
  /**
   * Opens the camera on a phone that has these, and gives the first one until another is asked for by its id.
   * @returns which one is open, how often one was stopped, and what was set on it
   */
  const openOn = async (cameras, zoom = { max: 8 }) => {
    const app = await ready();
    app.run(
      (all, zoomRange) => {
        window.stopped = 0;
        window.settings = [];
        /** A stream from one of the cameras. */
        const streamOf = ({ deviceId, focusMode }) => ({
          deviceId,
          getTracks: () => [{ stop: () => window.stopped++ }],
          getVideoTracks: () => [
            {
              getCapabilities: () => ({ focusMode, zoom: zoomRange }),
              getSettings: () => ({ deviceId }),
              applyConstraints: async ({ advanced }) => window.settings.push(...advanced),
            },
          ],
        });
        Object.defineProperty(navigator, 'mediaDevices', {
          value: {
            enumerateDevices: async () => all.map((camera) => ({ kind: 'videoinput', ...camera })),
            getUserMedia: async ({ video: { deviceId } }) => {
              const wanted = all.find((camera) => camera.deviceId === deviceId?.exact) ?? all[0];
              if (deviceId && wanted.isBusy) throw new Error('in use');
              return streamOf(wanted);
            },
          },
        });
        openCamera().then(({ deviceId }) => (window.opened = deviceId));
      },
      cameras,
      zoom,
    );
    await sleep(20);
    const { opened, stopped, settings } = app.w;
    return { opened, stopped, settings: [...settings] };
  };

  test('the camera that was given stays when it can focus, when it doesn’t say, and when there is no other', async () => {
    const focusing = { ...WIDE, focusMode: ['continuous'] };
    const silent = { ...WIDE, focusMode: undefined };
    const front = { deviceId: 'front', label: 'camera2 1, facing front', focusMode: ['manual'] };
    const microphone = { ...MAIN, kind: 'audioinput' };
    for (const cameras of [
      [focusing, MAIN],
      [silent, MAIN],
      [WIDE],
      [WIDE, front],
      [WIDE, microphone],
    ]) {
      expect(await openOn(cameras)).toMatchObject({ opened: 'wide', stopped: 0 });
    }
    const fixedFocus = { ...MAIN, focusMode: ['manual'] };
    expect(await openOn([fixedFocus])).toMatchObject({ opened: 'main', stopped: 0 });
  });

  test('when the main camera can’t be had after all, the first one comes back', async () => {
    const { opened, stopped } = await openOn([WIDE, { ...MAIN, isBusy: true }]);
    expect([opened, stopped]).toEqual(['wide', 1]);
  });

  test('it zooms in twice, or as far as the camera goes, and not when it can’t', async () => {
    /** The zoom that is set for a camera that zooms so far. */
    const zoomFor = async (max) =>
      (await openOn([MAIN], { max })).settings.find(({ zoom }) => zoom)?.zoom;
    expect([await zoomFor(8), await zoomFor(1.5), await zoomFor(1)]).toEqual([2, 1.5, undefined]);
  });
});
