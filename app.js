'use strict';

/* ---------- Helfer ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = (n) => String(n).padStart(2, '0');

const TYPES = {
  kampf: { label: 'Kampfsport', hint: 'z. B. Sparring, Pratzen, BJJ' },
  kraft: { label: 'Krafttraining', hint: 'z. B. Beine, Oberkörper, Ganzkörper' },
  lauf: { label: 'Joggen', hint: 'z. B. Lockerer Lauf, Intervalle' },
};
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };
const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - yearStart) / 864e5 + 1) / 7);
};
const fmtDay = (d) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const fmtLong = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/* ---------- Daten: Einheiten + Kampf in localStorage ---------- */

const STORE_KEY = 'fightcamp.v1';
const state = Object.assign(
  { sessions: [], fight: null, timer: { rounds: 3, work: 3, rest: 60 } },
  (() => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } })()
);
const save = () => {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch { alert('Speichern fehlgeschlagen. Der Browser-Speicher ist voll oder gesperrt.'); }
};

/* ---------- Daten: Bilder in IndexedDB ---------- */

let db = null;
let photos = []; // { id, sessionId, created, url }

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('fightcamp', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function tx(mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction('photos', mode);
    const out = fn(t.objectStore('photos'));
    t.oncomplete = () => resolve(out && out.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}
async function loadPhotos() {
  try {
    db = await openDB();
    const all = await tx('readonly', (s) => s.getAll());
    photos = all.map((p) => ({ id: p.id, sessionId: p.sessionId, created: p.created, url: URL.createObjectURL(p.blob) }));
  } catch (e) {
    console.warn('Bilder-Speicher nicht verfügbar', e);
  }
}
const photosOf = (sessionId) => photos.filter((p) => p.sessionId === sessionId).sort((a, b) => a.created - b.created);

// Verkleinert Fotos, damit der Speicher nicht mit Handy-Originalen vollläuft.
async function shrink(file, max = 1600) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    return blob || file;
  } catch {
    return file;
  }
}

/* ---------- Navigation ---------- */

const TABS = ['training', 'kampf', 'bilder'];
function showTab() {
  const tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'training';
  for (const t of TABS) {
    $(`#view-${t}`).hidden = t !== tab;
    const link = $(`.tabs a[data-tab="${t}"]`);
    if (t === tab) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
  render();
}
window.addEventListener('hashchange', showTab);

/* ---------- Training: Wochenansicht ---------- */

let weekStart = mondayOf(new Date());

function sessionHTML(s) {
  const meta = [TYPES[s.type].label];
  if (s.duration) meta.push(`${s.duration} Min.`);
  if (s.type === 'lauf' && s.distance) meta.push(`${String(s.distance).replace('.', ',')} km`);
  const thumbs = photosOf(s.id)
    .map((p) => `<button type="button" class="thumb" data-photo="${p.id}" aria-label="Bild ansehen"><img src="${p.url}" alt="" loading="lazy"></button>`)
    .join('');
  return `
    <article class="session${s.done ? ' done' : ''}" data-type="${s.type}" data-id="${s.id}">
      <input type="checkbox" class="tick" ${s.done ? 'checked' : ''} aria-label="${esc(s.title)} erledigt">
      <div>
        <p class="session-title">${esc(s.title)}</p>
        <p class="session-meta">${esc(meta.join(', '))}</p>
        ${s.note ? `<p class="session-note">${esc(s.note)}</p>` : ''}
        <div class="thumbs">${thumbs}</div>
      </div>
      <button type="button" class="btn small" data-edit>Bearbeiten</button>
    </article>`;
}

function renderWeek() {
  const today = toISO(new Date());
  const end = addDays(weekStart, 6);
  $('#week-title').textContent = `Woche ${isoWeek(weekStart)}`;
  $('#week-range').textContent = `${fmtDay(weekStart)} bis ${fmtDay(end)} ${end.getFullYear()}`;

  const from = toISO(weekStart), to = toISO(end);
  const week = state.sessions.filter((s) => s.date >= from && s.date <= to);
  const done = week.filter((s) => s.done).length;

  $('#week-progress').innerHTML = week.length
    ? `<div class="progress-bar">${[...week]
        .sort((a, b) => b.done - a.done)
        .map((s) => `<span data-type="${s.type}" class="${s.done ? 'done' : ''}"></span>`)
        .join('')}</div>
       <p class="muted">${done} von ${week.length} ${week.length === 1 ? 'Einheit' : 'Einheiten'} erledigt</p>`
    : `<p class="muted">Noch nichts geplant. Trag deine erste Einheit für diese Woche ein.</p>`;

  $('#days').innerHTML = DAY_NAMES.map((name, i) => {
    const d = addDays(weekStart, i);
    const iso = toISO(d);
    const items = week.filter((s) => s.date === iso).sort((a, b) => a.created - b.created);
    return `
      <div class="day${iso === today ? ' today' : ''}">
        <div>
          <p class="day-name">${name}</p>
          <p class="day-date">${iso === today ? 'Heute' : fmtDay(d)}</p>
        </div>
        <div class="day-body">
          ${items.map(sessionHTML).join('')}
          <button type="button" class="add-day" data-add="${iso}" aria-label="Einheit für ${name}, ${fmtDay(d)} eintragen">+ Einheit</button>
        </div>
      </div>`;
  }).join('');
}

$('#week-prev').onclick = () => { weekStart = addDays(weekStart, -7); renderWeek(); };
$('#week-next').onclick = () => { weekStart = addDays(weekStart, 7); renderWeek(); };
$('#week-today').onclick = () => { weekStart = mondayOf(new Date()); renderWeek(); };
$('#add-session').onclick = () => {
  const today = new Date();
  const inWeek = today >= weekStart && today < addDays(weekStart, 7);
  openSession(null, toISO(inWeek ? today : weekStart));
};

$('#days').addEventListener('click', (e) => {
  const add = e.target.closest('[data-add]');
  if (add) return openSession(null, add.dataset.add);
  const photo = e.target.closest('[data-photo]');
  if (photo) return openLightbox(photo.dataset.photo);
  const edit = e.target.closest('[data-edit]');
  if (edit) return openSession(edit.closest('.session').dataset.id);
});
$('#days').addEventListener('change', (e) => {
  if (!e.target.classList.contains('tick')) return;
  const s = state.sessions.find((x) => x.id === e.target.closest('.session').dataset.id);
  if (!s) return;
  s.done = e.target.checked;
  save();
  renderWeek();
});

/* ---------- Einheit eintragen / bearbeiten ---------- */

const sDialog = $('#session-dialog');
const sForm = $('#session-form');
let draft = null; // { id, isNew, add: [{id, blob, url}], remove: Set }

function syncTypeFields() {
  const type = sForm.elements.type.value;
  $('#distance-field').hidden = type !== 'lauf';
  sForm.elements.title.placeholder = TYPES[type].hint;
}
sForm.addEventListener('change', (e) => { if (e.target.name === 'type') syncTypeFields(); });

function renderDraftPhotos() {
  const kept = draft.isNew ? [] : photosOf(draft.id).filter((p) => !draft.remove.has(p.id));
  $('#draft-photos').innerHTML = [...kept, ...draft.add]
    .map((p) => `<button type="button" class="thumb" data-remove="${p.id}" aria-label="Bild entfernen"><img src="${p.url}" alt=""><span class="remove" aria-hidden="true">×</span></button>`)
    .join('');
}

function openSession(id, date) {
  const s = id ? state.sessions.find((x) => x.id === id) : null;
  draft = { id: s ? s.id : uid(), isNew: !s, add: [], remove: new Set() };
  sForm.reset();
  $('#session-dialog-title').textContent = s ? 'Einheit bearbeiten' : 'Einheit eintragen';
  $('#session-delete').hidden = !s;
  sForm.elements.type.value = s ? s.type : 'kampf';
  sForm.elements.title.value = s ? s.title : '';
  sForm.elements.date.value = s ? s.date : date;
  sForm.elements.duration.value = s?.duration || '';
  sForm.elements.distance.value = s?.distance || '';
  sForm.elements.note.value = s?.note || '';
  sForm.elements.done.checked = s ? s.done : false;
  syncTypeFields();
  renderDraftPhotos();
  sDialog.showModal();
}

$('#photo-input').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    const blob = await shrink(file);
    draft.add.push({ id: uid(), blob, url: URL.createObjectURL(blob) });
  }
  e.target.value = '';
  renderDraftPhotos();
});

$('#draft-photos').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove]');
  if (!btn) return;
  const pid = btn.dataset.remove;
  const i = draft.add.findIndex((p) => p.id === pid);
  if (i >= 0) { URL.revokeObjectURL(draft.add[i].url); draft.add.splice(i, 1); }
  else draft.remove.add(pid);
  renderDraftPhotos();
});

function discardDraft() {
  if (draft) draft.add.forEach((p) => URL.revokeObjectURL(p.url));
  draft = null;
}
$('#session-cancel').onclick = () => sDialog.close();
sDialog.addEventListener('close', discardDraft);

async function deletePhotos(ids) {
  if (!ids.length) return;
  if (db) await tx('readwrite', (st) => ids.forEach((id) => st.delete(id)));
  photos = photos.filter((p) => {
    if (!ids.includes(p.id)) return true;
    URL.revokeObjectURL(p.url);
    return false;
  });
}

sForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = sForm.elements;
  const type = f.type.value;
  const data = {
    type,
    title: f.title.value.trim() || TYPES[type].label,
    date: f.date.value,
    duration: Number(f.duration.value) || 0,
    distance: type === 'lauf' ? Number(f.distance.value) || 0 : 0,
    note: f.note.value.trim(),
    done: f.done.checked,
  };
  const existing = state.sessions.find((x) => x.id === draft.id);
  if (existing) Object.assign(existing, data);
  else state.sessions.push({ id: draft.id, created: Date.now(), ...data });
  save();

  try {
    await deletePhotos([...draft.remove]);
    if (draft.add.length) {
      if (!db) throw new Error('kein Bilder-Speicher');
      const now = Date.now();
      const rows = draft.add.map((p, i) => ({ id: p.id, sessionId: draft.id, created: now + i, blob: p.blob }));
      await tx('readwrite', (st) => rows.forEach((r) => st.put(r)));
      draft.add.forEach((p, i) => photos.push({ id: p.id, sessionId: draft.id, created: now + i, url: p.url }));
      draft.add = []; // URLs gehören jetzt zur Galerie
    }
  } catch (err) {
    console.warn(err);
    alert('Die Einheit ist gespeichert, die Bilder konnten aber nicht gesichert werden. Der Browser-Speicher ist voll oder gesperrt.');
  }

  weekStart = mondayOf(fromISO(data.date));
  sDialog.close();
  render();
});

$('#session-delete').onclick = async () => {
  if (!confirm('Diese Einheit mit allen Bildern löschen?')) return;
  const id = draft.id;
  state.sessions = state.sessions.filter((s) => s.id !== id);
  save();
  await deletePhotos(photosOf(id).map((p) => p.id));
  sDialog.close();
  render();
};

/* ---------- Kampf: Countdown ---------- */

const fDialog = $('#fight-dialog');
const fForm = $('#fight-form');
const fightDate = () => (state.fight ? new Date(`${state.fight.date}T${state.fight.time || '00:00'}`) : null);

function countdownParts() {
  const ms = fightDate() - Date.now();
  if (ms <= 0) return null;
  const sec = Math.floor(ms / 1000);
  return { d: Math.floor(sec / 86400), h: Math.floor(sec / 3600) % 24, m: Math.floor(sec / 60) % 60, s: sec % 60 };
}

function renderFight() {
  const f = state.fight;
  const strip = $('#fight-strip');
  const card = $('#fight-card');
  if (!f) {
    strip.innerHTML = '';
    card.innerHTML = `
      <div class="fight-empty">
        <h1>Kein Kampf angesetzt</h1>
        <p>Sobald ein Termin steht, trag ihn hier ein. Dann läuft der Countdown bis zum Kampftag.</p>
        <button type="button" class="btn primary" data-fight-edit>Kampf eintragen</button>
      </div>`;
    return;
  }
  const when = fmtLong(fightDate()) + (f.time ? `, ${f.time} Uhr` : '') + (f.place ? `, ${f.place}` : '');
  const c = countdownParts();
  card.innerHTML = `
    <div class="fight-card">
      <h1>${esc(f.name)}</h1>
      <p class="when">${esc(when)}</p>
      ${c
        ? `<div class="countdown" role="timer">
             <span class="days-left" id="cd-days">${c.d}</span>
             <div>
               <p class="days-label" id="cd-label">${c.d === 1 ? 'Tag' : 'Tage'}</p>
               <p class="clock" id="cd-clock">${pad(c.h)}:${pad(c.m)}:${pad(c.s)}</p>
             </div>
           </div>`
        : `<div class="countdown"><p class="days-label">Der Kampftag ist da oder vorbei.</p></div>`}
      <button type="button" class="btn" data-fight-edit>Kampf bearbeiten</button>
    </div>`;
  strip.innerHTML = c
    ? `<a class="fight-strip" href="#kampf"><b id="strip-days">${c.d === 0 ? 'Heute' : c.d}</b><span>${c.d === 0 ? '' : (c.d === 1 ? 'Tag' : 'Tage') + ' bis '}${esc(f.name)}</span></a>`
    : '';
}

function tickCountdown() {
  if (!state.fight) return;
  const c = countdownParts();
  const days = $('#cd-days');
  if (!c) { if (days) renderFight(); return; }
  if (days) {
    days.textContent = c.d;
    $('#cd-label').textContent = c.d === 1 ? 'Tag' : 'Tage';
    $('#cd-clock').textContent = `${pad(c.h)}:${pad(c.m)}:${pad(c.s)}`;
  }
  const sd = $('#strip-days');
  if (sd && sd.textContent !== String(c.d === 0 ? 'Heute' : c.d)) renderFight();
}
setInterval(tickCountdown, 1000);

$('#fight-card').addEventListener('click', (e) => {
  if (!e.target.closest('[data-fight-edit]')) return;
  const f = state.fight;
  fForm.reset();
  fForm.elements.name.value = f?.name || '';
  fForm.elements.date.value = f?.date || '';
  fForm.elements.time.value = f?.time || '';
  fForm.elements.place.value = f?.place || '';
  $('#fight-delete').hidden = !f;
  fDialog.showModal();
});
$('#fight-cancel').onclick = () => fDialog.close();
$('#fight-delete').onclick = () => {
  if (!confirm('Kampf und Countdown entfernen?')) return;
  state.fight = null;
  save();
  fDialog.close();
  renderFight();
};
fForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = fForm.elements;
  state.fight = { name: f.name.value.trim(), date: f.date.value, time: f.time.value, place: f.place.value.trim() };
  save();
  fDialog.close();
  renderFight();
});

/* ---------- Kampf: Rundentimer ---------- */

const rt = { phase: 'idle', round: 0, endsAt: 0, left: 0, running: false, lastBeep: -1, handle: 0, wake: null };
const rtEl = $('#round-timer');
const fmtClock = (sec) => `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
const PHASE_LABEL = { idle: 'Bereit', prep: 'Gleich geht es los', work: 'Runde', rest: 'Pause', done: 'Geschafft' };

let audio = null;
function beep(freq, dur) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(0.4, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.start();
    o.stop(audio.currentTime + dur);
  } catch { /* kein Ton verfügbar */ }
}

function rtReadSettings() {
  const t = state.timer;
  t.rounds = Math.min(30, Math.max(1, Math.round(Number($('#rt-rounds').value) || 3)));
  t.work = Math.min(30, Math.max(0.5, Number($('#rt-work').value) || 3));
  t.rest = Math.min(600, Math.max(0, Math.round(Number($('#rt-rest').value) || 0)));
  save();
}

function rtSetPhase(phase, seconds) {
  rt.phase = phase;
  rt.left = seconds;
  rt.endsAt = Date.now() + seconds * 1000;
  rt.lastBeep = -1;
}

function rtNext() {
  const t = state.timer;
  if (rt.phase === 'prep' || rt.phase === 'rest') {
    rt.round += 1;
    rtSetPhase('work', Math.round(t.work * 60));
    beep(880, 0.9);
  } else if (rt.phase === 'work') {
    beep(520, 1.2);
    if (rt.round >= t.rounds) return rtStop('done');
    if (t.rest > 0) rtSetPhase('rest', t.rest);
    else { rt.round += 1; rtSetPhase('work', Math.round(t.work * 60)); }
  }
}

function rtTick() {
  if (!rt.running) return;
  rt.left = Math.max(0, Math.ceil((rt.endsAt - Date.now()) / 1000));
  if (rt.left <= 3 && rt.left > 0 && rt.lastBeep !== rt.left) { rt.lastBeep = rt.left; beep(660, 0.12); }
  if (rt.left === 0) rtNext();
  rtRender();
}

function rtStop(phase) {
  clearInterval(rt.handle);
  rt.running = false;
  rt.phase = phase;
  rt.wake?.release?.().catch(() => {});
  rt.wake = null;
  if (phase === 'idle') rt.round = 0;
  rtRender();
}

function rtRender() {
  const t = state.timer;
  rtEl.dataset.phase = rt.phase;
  const active = rt.phase !== 'idle' && rt.phase !== 'done';
  $('#rt-phase').textContent = rt.phase === 'work' ? `Runde ${rt.round}` : PHASE_LABEL[rt.phase];
  $('#rt-time').textContent = fmtClock(active ? rt.left : rt.phase === 'done' ? 0 : Math.round(t.work * 60));
  $('#rt-round').textContent = active && rt.phase !== 'prep' ? `${rt.round} von ${t.rounds} Runden` : '';
  $('#rt-settings').hidden = active;
  $('#rt-start').textContent = !active ? 'Timer starten' : rt.running ? 'Pausieren' : 'Weiter';
}

$('#rt-start').onclick = async () => {
  const active = rt.phase !== 'idle' && rt.phase !== 'done';
  if (!active) {
    rtReadSettings();
    rt.round = 0;
    rtSetPhase('prep', 5);
  } else if (rt.running) {
    rt.running = false;
    clearInterval(rt.handle);
    rt.left = Math.max(1, Math.ceil((rt.endsAt - Date.now()) / 1000));
    return rtRender();
  } else {
    rt.endsAt = Date.now() + rt.left * 1000;
  }
  rt.running = true;
  beep(1, 0.01); // Ton nach Nutzeraktion freischalten
  try { rt.wake = await navigator.wakeLock?.request('screen'); } catch { /* Bildschirm bleibt evtl. nicht an */ }
  clearInterval(rt.handle);
  rt.handle = setInterval(rtTick, 200);
  rtRender();
};
$('#rt-reset').onclick = () => rtStop('idle');
$('#rt-settings').addEventListener('change', () => { rtReadSettings(); rtRender(); });

/* ---------- Bilder ---------- */

function renderGallery() {
  const byId = new Map(state.sessions.map((s) => [s.id, s]));
  const list = photos
    .filter((p) => byId.has(p.sessionId))
    .sort((a, b) => byId.get(b.sessionId).date.localeCompare(byId.get(a.sessionId).date) || b.created - a.created);
  $('#gallery').innerHTML = list.length
    ? list.map((p) => {
        const s = byId.get(p.sessionId);
        return `<figure>
          <button type="button" data-photo="${p.id}" aria-label="Bild ansehen"><img src="${p.url}" alt="" loading="lazy"></button>
          <figcaption>${esc(fmtDay(fromISO(s.date)))}, ${esc(s.title)}</figcaption>
        </figure>`;
      }).join('')
    : `<p class="gallery-empty">Noch keine Bilder. Häng beim Eintragen oder Bearbeiten einer Einheit Fotos an, dann sammeln sie sich hier.</p>`;
}
$('#gallery').addEventListener('click', (e) => {
  const b = e.target.closest('[data-photo]');
  if (b) openLightbox(b.dataset.photo);
});

function openLightbox(photoId) {
  const p = photos.find((x) => x.id === photoId);
  if (!p) return;
  const s = state.sessions.find((x) => x.id === p.sessionId);
  $('#lightbox-img').src = p.url;
  $('#lightbox-caption').textContent = s ? `${fmtLong(fromISO(s.date))}, ${s.title}` : '';
  $('#lightbox').showModal();
}
$('#lightbox-close').onclick = () => $('#lightbox').close();

/* ---------- Start ---------- */

function render() {
  renderFight();
  renderWeek();
  renderGallery();
}

$('#rt-rounds').value = state.timer.rounds;
$('#rt-work').value = state.timer.work;
$('#rt-rest').value = state.timer.rest;
rtRender();

loadPhotos().then(() => {
  showTab();
  navigator.storage?.persist?.().catch(() => {});
});
