// A clumsy, fast user, shared by the fuzz and soak tests. Runs inside the page: taps whatever is on screen, types good
// values and rubbish into every field, submits half-filled forms, jumps between screens. Returns what it did.
(function () {
  const NASTY = ['', ' ', '0', '-5', '1e9', 'NaN', '1,200', '12,5', '0.5', '2', '150', '1990', '70.5', '99999999999', '<img src=x onerror=alert(1)>', '"\'&', '🍜🍜', 'egg', 'chicken breast', 'a'.repeat(400), '../..', '%00', '٣'];
  // 'NaN' goes only into number fields, so NaN on screen is always a real fault and never someone's food name
  const HASH = ['#today', '#progress', '#you', '#welcome', '#welcome/1', '#welcome/2', '#welcome/3', '#welcome/4', '#welcome/5', '#welcome/99', '#howto', '#howto/3', '#howto/x', '#today/2026-02-30', '#today/2020-01-01', '#__proto__', '#constructor', '#%E0%A4%A'];
  const SKIP = '#reset,#exp,#saveWarnGo,#bkGo,#crashReload,#updGo,#yUpd,input[type=file]';
  window.monkey = (rnd, steps, skip = '#none') => {
    const did = [], pick = l => l[Math.floor(rnd() * l.length)];
    for (let i = 0; i < steps; i++) {
      const d = document.querySelector('#sheet'), root = d.open || d.hasAttribute('open') ? d : document, r = rnd();
      try {
        if (r < .05) { const h = pick(HASH); did.push(h); location.hash = h; }
        else if (r < .4 && root.querySelector('input:not([type=file]):not([type=checkbox]),textarea,select')) { const e = pick([...root.querySelectorAll('input:not([type=file]):not([type=checkbox]),textarea,select')]); const v = e.tagName === 'SELECT' ? pick([...e.options]).value : e.type === 'date' ? pick([today(), addDays(today(), -30), '', '1999-01-01']) : pick(NASTY).replace('NaN', /decimal|numeric/.test(e.inputMode) ? 'NaN' : 'Nan'); did.push(`${e.id}=${v.slice(0, 20)}`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
        else if (r < .44 && root.querySelector('.ruler')) { const e = pick([...root.querySelectorAll('.ruler')]); did.push('turn ' + e.id); e.scrollLeft = Math.floor(rnd() * 3000); e.dispatchEvent(new Event('scroll')); }
        else if (r < .5 && root.querySelector('form')) { const f = pick([...root.querySelectorAll('form')]); did.push('submit ' + f.id); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
        else { const l = [...root.querySelectorAll('button,a[href^="#"],summary,input[type=checkbox]')].filter(e => !e.disabled && !e.closest('[hidden]') && !e.matches(SKIP) && !e.matches(skip)); if (!l.length) continue; const e = pick(l); did.push('tap ' + (e.id || e.className || e.textContent).slice(0, 24)); e.click(); if (rnd() < .15 && e.isConnected) e.click(); }
      } catch (x) { throw new Error(`${x.message}\n${x.stack}\nafter: ${did.slice(-8).join(' → ')}`); }
      if (document.querySelector('#crashReload')) throw new Error('crash card after: ' + did.slice(-8).join(' → '));
      if (/NaN|Infinity|undefined|\[object/.test(document.querySelector('#view').textContent)) throw new Error('bad text on screen: …' + (document.querySelector('#view').textContent.match(/.{0,60}(NaN|Infinity|undefined|\[object).{0,60}/) || [''])[0] + '… after: ' + did.slice(-8).join(' → '));
    }
    return did;
  };
  // What must always hold: the live record is exactly what a reload would accept, so nothing on screen can be lost or altered by closing the app.
  window.stateFaults = () => { const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v, strip = o => { const c = canon(o); delete c._saved; return JSON.stringify(c); }, a = strip(S), b = strip(hydrate(JSON.parse(JSON.stringify(S)))); if (a === b) return ''; let i = 0; while (a[i] === b[i]) i++; return `a reload would change the data near: ${a.slice(Math.max(0, i - 80), i + 60)}  →  ${b.slice(Math.max(0, i - 20), i + 60)}`; };
})();
