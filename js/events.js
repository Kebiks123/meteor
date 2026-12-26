/* Eventy: daty, opisy i odliczanie. Tu zmienia się treść. */
window.METEOR_EVENTS = (function () {
  'use strict';
  // godziny w polskim czasie zimowym (+01:00); "end" można pominąć, gdy nie wiadomo, kiedy event się skończy
  const LIST = [
    { id: 'golden', start: '2026-12-27T17:00:00+01:00', end: '2026-12-27T18:00:00+01:00' },
    { id: 'wars', start: '2026-12-27T19:30:00+01:00' }
  ];
  const DATE = '27 grudnia';

  const day = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(d); // RRRR-MM-DD
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); };
  const shift = () => Math.round((Date.parse(day(new Date(LIST[0].start))) - Date.parse(day(new Date()))) / 864e5); // ile dni do eventów

  function status(e, now) {
    const a = Date.parse(e.start), b = e.end ? Date.parse(e.end) : 0;
    if (now < a) return ['Start za', clock(a - now)];
    if (b ? now < b : day(new Date(now)) === day(new Date(a))) return b ? ['Trwa! Koniec za', clock(b - now)] : ['Trwa!', ''];
    return ['Zakończone', ''];
  }
  function when() { const d = shift(); return d === 1 ? 'Jutro' : d === 0 ? 'Dziś' : DATE; }
  function refresh() {
    const now = Date.now(), d = shift();
    document.getElementById('when').textContent = d === 1 || d === 0 ? when() + ', ' + DATE : DATE;
    LIST.forEach((e) => {
      const box = document.getElementById(e.id), [label, time] = status(e, now);
      box.querySelector('.label').textContent = label; box.querySelector('.clock').textContent = time; box.classList.toggle('over', label === 'Zakończone');
    });
  }
  refresh(); setInterval(refresh, 1000);
  return { when, refresh };
})();
