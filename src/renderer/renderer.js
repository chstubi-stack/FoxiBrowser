'use strict';

// ── DOM-REFERENZEN ─────────────────────────────────────────────────────────
const webview       = document.getElementById('browser-view');
const homePage      = document.getElementById('home-page');
const blockedPage   = document.getElementById('blocked-page');
const timeLimitPage = document.getElementById('time-limit-page');
const addressBar    = document.getElementById('address-bar');
const lockIcon      = document.getElementById('lock-icon');
const loadingBar    = document.getElementById('loading-progress');
const btnBack       = document.getElementById('btn-back');
const btnForward    = document.getElementById('btn-forward');
const btnHome       = document.getElementById('btn-home');
const btnReload     = document.getElementById('btn-reload');
const btnGo         = document.getElementById('btn-go');
const favGrid       = document.getElementById('favorites-grid');
const blockedReason = document.getElementById('blocked-reason');
const timeDisplay   = document.getElementById('time-display');
const timeLabel     = document.getElementById('time-remaining-label');

// ── ALTERSPROFILE ──────────────────────────────────────────────────────────
const AGE_PROFILES = {
  klein: {
    label: 'Klein (3–6)',
    favorites: [
      { name: 'YouTube Kids',         url: 'https://www.youtubekids.com',    emoji: '📺', color: '#FF0000' },
      { name: 'KiKA',                 url: 'https://www.kika.de',            emoji: '🎬', color: '#009FE3' },
      { name: 'Die Maus',             url: 'https://www.wdrmaus.de',         emoji: '🐭', color: '#FF6600' },
      { name: 'tivi',                 url: 'https://www.tivi.de',            emoji: '🌟', color: '#6600CC' },
      { name: 'Toggo',                url: 'https://www.toggo.de',           emoji: '🦁', color: '#E31E24' },
      { name: 'Sesamstraße',          url: 'https://www.sesamstrasse.de',    emoji: '🐸', color: '#2E7D32' },
    ],
  },
  mittel: {
    label: 'Mittel (7–10)',
    favorites: [
      { name: 'YouTube Kids',         url: 'https://www.youtubekids.com',                       emoji: '📺', color: '#FF0000' },
      { name: 'KiKA',                 url: 'https://www.kika.de',                               emoji: '🎬', color: '#009FE3' },
      { name: 'Die Maus',             url: 'https://www.wdrmaus.de',                            emoji: '🐭', color: '#FF6600' },
      { name: 'logo! Nachrichten',    url: 'https://www.zdf.de/kinder/logo',                    emoji: '📰', color: '#0A75B9' },
      { name: 'Blinde Kuh',           url: 'https://www.blinde-kuh.de',                         emoji: '🐄', color: '#FF9900' },
      { name: 'Wikipedia',            url: 'https://de.wikipedia.org/wiki/Wikipedia:Hauptseite', emoji: '📚', color: '#3366CC' },
      { name: 'Scratch',              url: 'https://scratch.mit.edu',                           emoji: '🐱', color: '#FF8C1A' },
    ],
  },
  gross: {
    label: 'Groß (11–14)',
    favorites: [
      { name: 'Wikipedia',            url: 'https://de.wikipedia.org/wiki/Wikipedia:Hauptseite', emoji: '📚', color: '#3366CC' },
      { name: 'YouTube',              url: 'https://www.youtube.com',                            emoji: '▶️',  color: '#FF0000' },
      { name: 'Khan Academy',         url: 'https://de.khanacademy.org',                         emoji: '🎓', color: '#14BF96' },
      { name: 'Scratch',              url: 'https://scratch.mit.edu',                            emoji: '🐱', color: '#FF8C1A' },
      { name: 'Planet Wissen',        url: 'https://www.planet-wissen.de',                       emoji: '🌍', color: '#1565C0' },
      { name: 'ZDFtivi',              url: 'https://www.zdf.de/kinder',                          emoji: '📺', color: '#E53935' },
      { name: 'Spiegel Kids',         url: 'https://www.spiegel.de/thema/spiegel_wissen',        emoji: '📰', color: '#C62828' },
    ],
  },
};

// ── STANDARD-FAVORITEN ─────────────────────────────────────────────────────
const DEFAULT_FAVORITES = AGE_PROFILES.mittel.favorites;

// ── ZUSTAND ────────────────────────────────────────────────────────────────
let isHome           = true;
let lastBlockedByMain= false;
let timeLimitReached = false;
let emergencyActive  = false;   // Notzustand (Sperre wurde umgangen) – nur per Eltern-PIN lösbar
let currentFavorites = [...DEFAULT_FAVORITES];
let pendingUrl       = null;   // URL die nach PIN-Eingabe geöffnet werden soll
let pinCallback      = null;   // Funktion die nach erfolgreicher PIN-Eingabe aufgerufen wird
let pinBuffer        = '';

// ══════════════════════════════════════════════════════════════════════════
// ANSICHTEN
// ══════════════════════════════════════════════════════════════════════════

function hideAll() {
  homePage.classList.add('hidden');
  blockedPage.classList.add('hidden');
  timeLimitPage.classList.add('hidden');
  webview.classList.add('hidden');
}

function showHome() {
  if (emergencyActive) { showEmergency(); return; }
  if (timeLimitReached) { showTimeLimitPage(); return; }
  window.foxiAPI.reportView('home');
  isHome = true;
  hideAll();
  homePage.classList.remove('hidden');
  addressBar.value = '';
  lockIcon.style.opacity = '0.35';
  btnBack.disabled = btnForward.disabled = btnReload.disabled = true;
  try { webview.loadURL('about:blank'); } catch (_) {}
  window.foxiAPI.reportChildNav('', '');
}

function showBrowser(url) {
  if (emergencyActive) { showEmergency(); return; }
  if (timeLimitReached) { showTimeLimitPage(); return; }
  window.foxiAPI.reportView('browser');
  isHome = false;
  hideAll();
  webview.classList.remove('hidden');
  addressBar.value = url;
  updateLockIcon(url);
  btnReload.disabled = false;
  try { webview.loadURL(url); } catch (_) { webview.src = url; }
  updateNavButtons();
}

function showBlocked(data) {
  if (emergencyActive) { showEmergency(); return; }
  if (timeLimitReached) { showTimeLimitPage(); return; }
  window.foxiAPI.reportView('blocked');
  lastBlockedByMain = true;
  hideAll();
  blockedPage.classList.remove('hidden');
  blockedReason.textContent = `"${data.hostname}" ist für Kinder nicht verfügbar.`;
  addressBar.value = '';
  lockIcon.style.opacity = '0.35';
}

function pauseWebviewMedia() {
  // Läuft im Kind-Webview: alle Video/Audio-Elemente pausieren (auch in
  // gleichartigen iframes), damit bei Pause/Zeitlimit nicht heimlich
  // im Hintergrund weiter Video/Ton läuft.
  const code = `(function(){
    function pauseAll(doc){
      try {
        doc.querySelectorAll('video, audio').forEach(function(el){ try { el.pause(); } catch(e){} });
        doc.querySelectorAll('iframe').forEach(function(f){
          try { if (f.contentDocument) pauseAll(f.contentDocument); } catch(e){}
        });
      } catch(e){}
    }
    pauseAll(document);
  })();`;
  try { webview.executeJavaScript(code).catch(() => {}); } catch (_) {}
}

// Seite wirklich entladen (nicht nur verstecken) – sonst läuft z.B. YouTube
// im Hintergrund weiter oder lässt sich per Leertaste wieder starten.
function unloadWebview() {
  pauseWebviewMedia();
  try { webview.stop(); } catch (_) {}
  try { webview.loadURL('about:blank'); } catch (_) {}
  try { webview.blur(); } catch (_) {}
  addressBar.value = '';
  window.foxiAPI.reportChildNav('', '');
}

function showEmergency() {
  emergencyActive  = true;
  timeLimitReached = true;
  window.foxiAPI.reportView('emergency');
  hideAll();
  unloadWebview();
  try { document.getElementById('parent-panel').classList.add('hidden'); } catch (_) {}
  try { hideCtxMenu(); } catch (_) {}
  document.body.classList.add('emergency');
  document.getElementById('emergency-overlay').classList.remove('hidden');
}

// Text der Sperrseite passend zum Grund (limit | pause | schedule)
function setLockReason(reason, info) {
  const icon = document.getElementById('tl-icon');
  const title = document.getElementById('tl-title');
  const text = document.getElementById('tl-text');
  if (reason === 'schedule') {
    icon.textContent = '🌙';
    title.textContent = 'Für heute ist Schluss mit Surfen!';
    text.textContent = (info && info.from)
      ? `Ab ${info.from} Uhr darfst du wieder surfen. Bis dahin: Pause!`
      : 'Jetzt ist Pause. Frag Mama oder Papa, wenn du weitersurfen möchtest.';
  } else if (reason === 'pause') {
    icon.textContent = '⏸️';
    title.textContent = 'Pause!';
    text.textContent = 'Mama oder Papa haben eine Pause eingelegt.';
  } else {
    icon.textContent = '⏰';
    title.textContent = 'Die Surfzeit für heute ist vorbei!';
    text.textContent = 'Bitte frag Mama oder Papa wenn du weitersurfen möchtest.';
  }
}

function showTimeLimitPage(reason, info) {
  if (emergencyActive) { showEmergency(); return; }
  if (reason) setLockReason(reason, info);
  timeLimitReached = true;
  window.foxiAPI.reportView('locked');
  hideAll();
  timeLimitPage.classList.remove('hidden');
  unloadWebview();
}

function updateLockIcon(url) {
  lockIcon.style.opacity = url.startsWith('https://') ? '1' : '0.4';
}
function updateNavButtons() {
  try { btnBack.disabled = !webview.canGoBack(); btnForward.disabled = !webview.canGoForward(); } catch (_) {}
}
function setLoading(pct) {
  loadingBar.style.width = pct + '%';
  loadingBar.style.opacity = (pct > 0 && pct < 100) ? '1' : '0';
}

// ══════════════════════════════════════════════════════════════════════════
// PIN-DIALOG
// ══════════════════════════════════════════════════════════════════════════

const pinOverlay  = document.getElementById('pin-overlay');
const pinDots     = [0,1,2,3].map(i => document.getElementById(`dot-${i}`));
const pinErrorEl  = document.getElementById('pin-error');

function openPinDialog(title, subtitle, onSuccess, onCancel) {
  pinBuffer = '';
  pinCallback = onSuccess;
  pinErrorEl.classList.add('hidden');
  document.getElementById('pin-title').textContent    = title    || 'Mama oder Papa fragen!';
  document.getElementById('pin-subtitle').textContent = subtitle || 'Bitte die PIN eingeben';
  updatePinDots();
  pinOverlay.classList.remove('hidden');
  pinOverlay._onCancel = onCancel;
}

function closePinDialog() {
  pinOverlay.classList.add('hidden');
  pinBuffer = '';
  if (pinOverlay._onCancel) { pinOverlay._onCancel(); pinOverlay._onCancel = null; }
  pinCallback = null;
}

function updatePinDots() {
  pinDots.forEach((dot, i) => {
    dot.classList.toggle('filled', i < pinBuffer.length);
  });
}

async function submitPin() {
  if (pinBuffer.length < 4) return;
  const ok = await window.foxiAPI.verifyPin(pinBuffer);
  if (ok) {
    pinErrorEl.classList.add('hidden');
    pinOverlay.classList.add('hidden');
    pinOverlay._onCancel = null;
    const cb = pinCallback;
    const enteredPin = pinBuffer;
    pinCallback = null;
    pinBuffer = '';
    updatePinDots();
    if (cb) cb(enteredPin);
  } else {
    pinBuffer = '';
    updatePinDots();
    pinErrorEl.classList.remove('hidden');
    pinErrorEl.classList.remove('shake');
    void pinErrorEl.offsetWidth; // Reflow für Animation
    pinErrorEl.classList.add('shake');
  }
}

// Numpad-Events (Maus)
document.getElementById('pin-numpad').addEventListener('click', e => {
  const btn = e.target.closest('.pin-key');
  if (!btn) return;
  if (btn.id === 'pin-delete') {
    pinBuffer = pinBuffer.slice(0, -1);
    updatePinDots();
  } else if (btn.id === 'pin-cancel') {
    closePinDialog();
  } else if (btn.dataset.digit !== undefined && pinBuffer.length < 4) {
    pinBuffer += btn.dataset.digit;
    updatePinDots();
    if (pinBuffer.length === 4) setTimeout(submitPin, 120);
  }
});

// Tastatur-Numpad + Zahlenreihe
document.addEventListener('keydown', e => {
  if (pinOverlay.classList.contains('hidden')) return;
  const digit = e.key >= '0' && e.key <= '9' ? e.key : null;
  if (digit && pinBuffer.length < 4) {
    pinBuffer += digit;
    updatePinDots();
    if (pinBuffer.length === 4) setTimeout(submitPin, 120);
  } else if (e.key === 'Backspace') {
    pinBuffer = pinBuffer.slice(0, -1);
    updatePinDots();
  } else if (e.key === 'Escape') {
    closePinDialog();
  }
});

// ══════════════════════════════════════════════════════════════════════════
// ADRESSLEISTE – PIN-GATE
// ══════════════════════════════════════════════════════════════════════════

function requestNavigation(input) {
  if (!input.trim()) return;
  pendingUrl = input;
  openPinDialog(
    'Mama oder Papa fragen!',
    `Adresse öffnen: ${input.length > 40 ? input.slice(0,40)+'…' : input}`,
    async () => {
      const url = await window.foxiAPI.navigate(pendingUrl);
      if (url) showBrowser(url);
      pendingUrl = null;
    },
    () => { pendingUrl = null; }
  );
}

btnGo.addEventListener('click', () => {
  const val = addressBar.value.trim();
  if (val) requestNavigation(val);
});

addressBar.addEventListener('click', () => {
  // Adressleiste ist readonly – Klick öffnet PIN-Dialog
  openPinDialog(
    'Mama oder Papa fragen!',
    'Bitte die PIN eingeben um eine Adresse einzugeben',
    () => {
      // Adressleiste editierbar machen
      addressBar.removeAttribute('readonly');
      addressBar.focus();
      addressBar.select();
    },
    () => {}
  );
});

addressBar.addEventListener('blur', () => {
  // Nach Verlassen wieder sperren
  setTimeout(() => addressBar.setAttribute('readonly', ''), 200);
});

addressBar.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const val = addressBar.value.trim();
    addressBar.setAttribute('readonly', '');
    if (val) requestNavigation(val);
  }
  if (e.key === 'Escape') {
    addressBar.setAttribute('readonly', '');
    addressBar.blur();
  }
});

// ══════════════════════════════════════════════════════════════════════════
// FAVORITEN
// ══════════════════════════════════════════════════════════════════════════

function buildFavCard(fav) {
  const card = document.createElement('div');
  card.className = 'fav-card';
  card.style.setProperty('--card-color', fav.color || '#FF6B35');
  card.title = fav.name;

  if (fav.emoji) {
    const em = document.createElement('span');
    em.className = 'fav-emoji';
    em.textContent = fav.emoji;
    card.appendChild(em);
  } else {
    const img = document.createElement('img');
    img.src = fav.icon || '';
    img.alt = fav.name;
    img.onerror = () => {
      const em = document.createElement('span');
      em.className = 'fav-emoji';
      em.textContent = '🌐';
      img.replaceWith(em);
    };
    card.appendChild(img);
  }

  const label = document.createElement('span');
  label.className = 'fav-label';
  label.textContent = fav.name;
  card.appendChild(label);

  // Favoriten brauchen KEINE PIN (explizit erlaubte Seiten)
  card.addEventListener('click', async () => {
    const url = await window.foxiAPI.navigate(fav.url);
    if (url) showBrowser(url);
  });
  return card;
}

async function loadFavorites() {
  const settings = await window.foxiAPI.getSettings();
  const age = settings.ageProfile || 'mittel';
  applyAgeTheme(age);
  const saved = await window.foxiAPI.getFavorites();
  if (saved) {
    currentFavorites = saved;
  } else {
    // Noch nie gespeichert (Erststart) → Alters-Standardliste übernehmen und
    // persistieren, damit sie z.B. im Fernzugriff bearbeitet werden kann.
    currentFavorites = [...AGE_PROFILES[age].favorites];
    await window.foxiAPI.setFavorites(currentFavorites);
  }
  renderFavGrid();
}

function getTimeBadge() {
  const h = new Date().getHours();
  if (h >= 5  && h < 11) return '☀️ Guten Morgen!';
  if (h >= 11 && h < 14) return '🍽️ Mittagszeit';
  if (h >= 14 && h < 18) return '🌤️ Guten Nachmittag!';
  if (h >= 18 && h < 22) return '🌆 Guten Abend!';
  return '🌙 Gute Nacht!';
}

function applyAgeTheme(age) {
  document.body.setAttribute('data-age', age);

  const badge    = document.getElementById('home-time-badge');
  const greeting = document.getElementById('home-greeting');
  const subtitle = document.getElementById('home-subtitle');

  if (badge)    badge.textContent = getTimeBadge();

  if (age === 'klein') {
    if (greeting) greeting.textContent = 'Hallo! Was möchtest du heute machen? 🦊';
    if (subtitle) subtitle.textContent = 'Tippe einfach auf ein Bild!';
  } else if (age === 'gross') {
    if (greeting) greeting.textContent = 'Hallo! Wohin geht\'s heute?';
    if (subtitle) subtitle.textContent = 'Tippe auf eine Seite oder gib oben eine Adresse ein.';
  } else {
    if (greeting) greeting.textContent = 'Hallo! Wohin möchtest du heute? 🦊';
    if (subtitle) subtitle.textContent = 'Tippe auf eine Seite oder bitte Mama/Papa um eine neue Adresse.';
  }
}

function renderFavGrid() {
  favGrid.innerHTML = '';
  currentFavorites.forEach(fav => favGrid.appendChild(buildFavCard(fav)));
}

// ══════════════════════════════════════════════════════════════════════════
// NAVIGATIONS-BUTTONS
// ══════════════════════════════════════════════════════════════════════════

btnHome.addEventListener('click', showHome);
btnBack.addEventListener('click',    () => { try { webview.goBack();    } catch(_){} });
btnForward.addEventListener('click', () => { try { webview.goForward(); } catch(_){} });
btnReload.addEventListener('click',  () => { try { webview.reload();    } catch(_){} });

document.getElementById('btn-go-home-blocked').addEventListener('click', showHome);
document.getElementById('btn-time-parent').addEventListener('click', () => {
  openPinDialog('Eltern-Bereich', 'PIN eingeben um weiterzusurfen', async () => {
    await window.foxiAPI.resetUsageToday();
    await window.foxiAPI.unlockChild();
    timeLimitReached = false;
    showHome();
  }, () => {});
});

// Notzustand: Freigabe nur mit Eltern-PIN. Danach gilt wieder der normale
// Zustand (eine laufende Pause / ein abgelaufenes Limit bleibt bestehen).
document.getElementById('btn-emergency-parent').addEventListener('click', () => {
  openPinDialog('Eltern-PIN', 'Notzustand aufheben', async (pin) => {
    const ok = await window.foxiAPI.clearEmergency(pin);
    if (!ok) return;
    emergencyActive = false;
    document.body.classList.remove('emergency');
    document.getElementById('emergency-overlay').classList.add('hidden');
    await applyTimeStatus();
  }, () => {});
});
window.foxiAPI.onEmergencyLock(() => showEmergency());

// Aktuellen Sperr-Status vom Hauptprozess holen und passende Ansicht zeigen
async function applyTimeStatus() {
  try {
    const status = await window.foxiAPI.getTimeStatus();
    if (status && status.emergency) { showEmergency(); return; }
    if (status && status.blocked)   { showTimeLimitPage(status.reason, { from: status.scheduleFrom }); return; }
    timeLimitReached = false;
    showHome();
  } catch (_) { showHome(); }
}

// Fenster-Steuerung
document.getElementById('btn-minimize').addEventListener('click', () => window.foxiAPI.minimize());
document.getElementById('btn-maximize').addEventListener('click', () => window.foxiAPI.maximize());
document.getElementById('btn-close').addEventListener('click',    () => window.foxiAPI.close());

// ══════════════════════════════════════════════════════════════════════════
// WEBVIEW-EVENTS
// ══════════════════════════════════════════════════════════════════════════

webview.addEventListener('did-start-loading', () => { setLoading(30); lastBlockedByMain = false; });
webview.addEventListener('did-stop-loading',  () => { setLoading(100); setTimeout(() => setLoading(0), 400); updateNavButtons(); });
webview.addEventListener('did-fail-load', e  => { setLoading(0); if (e.errorCode !== -3) updateNavButtons(); });

let pageStartTime = null;
let lastHistoryUrl = null;

async function savePageDuration() {
  if (pageStartTime && lastHistoryUrl) {
    const duration = Math.round((Date.now() - pageStartTime) / 1000);
    if (duration > 2) await window.foxiAPI.updateHistoryDuration({ url: lastHistoryUrl, duration });
  }
}

webview.addEventListener('did-navigate', async e => {
  if (lastBlockedByMain) return;
  await savePageDuration();
  pageStartTime = Date.now();
  lastHistoryUrl = e.url;
  addressBar.value = e.url;
  updateLockIcon(e.url);
  updateNavButtons();
  window.foxiAPI.addHistory({ url: e.url, title: e.url });
  window.foxiAPI.reportChildNav(e.url, e.url);
});

webview.addEventListener('did-navigate-in-page', e => {
  if (lastBlockedByMain) return;
  addressBar.value = e.url;
  updateLockIcon(e.url);
  updateNavButtons();
  window.foxiAPI.reportChildNav(e.url, document.title.replace(' – FoxiBrowser', ''));
});

webview.addEventListener('page-title-updated', e => {
  document.title = e.title ? `${e.title} – FoxiBrowser` : 'FoxiBrowser';
  if (addressBar.value) window.foxiAPI.addHistory({ url: addressBar.value, title: e.title });
  window.foxiAPI.reportChildNav(addressBar.value, e.title);
});

// Blockiert-Meldung vom Hauptprozess
window.foxiAPI.onBlocked(data => showBlocked(data));

// ══════════════════════════════════════════════════════════════════════════
// NUTZUNGSZEIT-EVENTS
// ══════════════════════════════════════════════════════════════════════════

window.foxiAPI.onTimeUpdate(data => {
  if (data.limitSeconds <= 0) { timeDisplay.classList.add('hidden'); return; }
  const totalSecs = Math.max(0, Math.floor(data.remainingSeconds));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  const secsStr = String(secs).padStart(2, '0');
  timeDisplay.classList.remove('hidden');
  timeLabel.textContent = `${mins}:${secsStr} übrig`;
  if (totalSecs <= 600) timeDisplay.classList.add('warning');
  else                  timeDisplay.classList.remove('warning');
});

window.foxiAPI.onTimeLimitReached(() => showTimeLimitPage('limit'));

// ══════════════════════════════════════════════════════════════════════════
// ELTERN-PANEL
// ══════════════════════════════════════════════════════════════════════════

const parentPanel = document.getElementById('parent-panel');

// Eltern-Button → PIN-Dialog → Panel öffnen
document.getElementById('btn-parent').addEventListener('click', () => {
  openPinDialog('Eltern-Bereich', 'Bitte die Eltern-PIN eingeben', openParentPanel, () => {});
});

async function openParentPanel() {
  parentPanel.classList.remove('hidden');
  await loadParentHistory();
  await loadParentTime();
  loadParentFavorites();
}

document.getElementById('parent-close').addEventListener('click', () => {
  parentPanel.classList.add('hidden');
});

// Bug-Screenshot (optional) – als Data-URL im Speicher halten
let bugImageDataUrl = null;
const bugImageInput = document.getElementById('bug-image');
if (bugImageInput) {
  bugImageInput.addEventListener('change', () => {
    const file = bugImageInput.files && bugImageInput.files[0];
    const msg  = document.getElementById('bug-msg');
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      bugImageInput.value = '';
      msg.textContent = '⚠️ Bild ist zu groß (max. 5 MB).'; msg.className = 'error'; msg.classList.remove('hidden');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      bugImageDataUrl = reader.result;
      document.getElementById('bug-image-thumb').src = bugImageDataUrl;
      document.getElementById('bug-image-preview').classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('bug-image-remove').addEventListener('click', () => {
    bugImageDataUrl = null;
    bugImageInput.value = '';
    document.getElementById('bug-image-preview').classList.add('hidden');
  });
}

document.getElementById('btn-send-bug').addEventListener('click', async () => {
  const title = document.getElementById('bug-title').value.trim();
  const body  = document.getElementById('bug-body').value.trim();
  const msg   = document.getElementById('bug-msg');
  if (!title) { msg.textContent = '⚠️ Bitte einen Titel eingeben.'; msg.className = 'error'; msg.classList.remove('hidden'); return; }
  const btn = document.getElementById('btn-send-bug');
  btn.disabled = true; btn.textContent = '⏳ Wird gesendet…';
  const result = await window.foxiAPI.createBugReport({ title, body, image: bugImageDataUrl });
  btn.disabled = false; btn.textContent = '📤 Bericht absenden';
  if (result.ok) {
    msg.textContent = `✅ Bug #${result.number} wurde erfolgreich gemeldet!`;
    msg.className = 'success'; msg.classList.remove('hidden');
    document.getElementById('bug-title').value = '';
    document.getElementById('bug-body').value  = '';
    bugImageDataUrl = null;
    if (bugImageInput) bugImageInput.value = '';
    document.getElementById('bug-image-preview').classList.add('hidden');
  } else {
    msg.textContent = `❌ Fehler: ${result.error}`;
    msg.className = 'error'; msg.classList.remove('hidden');
  }
});

document.getElementById('pwb-min').addEventListener('click',   () => window.foxiAPI.minimize());
document.getElementById('pwb-max').addEventListener('click',   () => window.foxiAPI.maximize());
document.getElementById('pwb-close').addEventListener('click', () => window.foxiAPI.close());

// Tabs
document.getElementById('parent-tabs').addEventListener('click', async e => {
  const btn = e.target.closest('.tab-btn');
  if (!btn) return;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
  btn.classList.add('active');
  const tab = document.getElementById(`tab-${btn.dataset.tab}`);
  tab.classList.remove('hidden');
  if (btn.dataset.tab === 'history')   await loadParentHistory();
  if (btn.dataset.tab === 'time')      await loadParentTime();
  if (btn.dataset.tab === 'favorites') loadParentFavorites();
  if (btn.dataset.tab === 'profile')   await loadParentProfile();
  if (btn.dataset.tab === 'system')    await loadDefaultBrowserStatus();
  if (btn.dataset.tab === 'pin')       await loadRecoverySetup();
});

// ── Tab: System (Standard-Browser) ────────────────────────────────────────
async function loadDefaultBrowserStatus() {
  const el = document.getElementById('default-browser-status');
  if (!el) return;
  try {
    const isDefault = await window.foxiAPI.getDefaultBrowserStatus();
    el.textContent = isDefault ? '✅ FoxiBrowser ist als http/https-Handler registriert.'
                               : 'ℹ️ FoxiBrowser ist noch nicht als Standard-Browser gesetzt.';
    el.style.color = isDefault ? '#2e7d32' : '';
  } catch (_) { el.textContent = ''; }
}

const btnSetDefaultBrowser = document.getElementById('btn-set-default-browser');
if (btnSetDefaultBrowser) {
  btnSetDefaultBrowser.addEventListener('click', async () => {
    btnSetDefaultBrowser.disabled = true;
    await window.foxiAPI.setDefaultBrowser();
    btnSetDefaultBrowser.disabled = false;
    const el = document.getElementById('default-browser-status');
    if (el) { el.textContent = '➡️ Windows-Einstellungen geöffnet – bitte FoxiBrowser unter „Webbrowser" auswählen.'; el.style.color = '#e55a25'; }
  });
}

// ── Tab: Verlauf ──────────────────────────────────────────────────────────

let historyFilterDate = null; // null = letzte 48h

function toDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function buildHistoryDateTabs(history) {
  const tabs   = document.getElementById('history-date-tabs');
  const picker = document.getElementById('history-date-picker');
  tabs.innerHTML = '';

  // Einzigartige Tage sammeln
  const days = [...new Set(history.map(e => toDateKey(new Date(e.time))))].sort().reverse();

  // "Letzte 48h" Tab
  const btn48 = document.createElement('button');
  btn48.type = 'button';
  btn48.className = 'hd-tab' + (historyFilterDate === null ? ' active' : '');
  btn48.textContent = '⏱ 48h';
  btn48.addEventListener('click', () => {
    historyFilterDate = null;
    picker.value = '';
    renderHistory(history);
  });
  tabs.appendChild(btn48);

  // Letzten 7 Tage als Tabs
  days.slice(0, 7).forEach(day => {
    const d   = new Date(day + 'T12:00:00');
    const lbl = d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hd-tab' + (historyFilterDate === day ? ' active' : '');
    btn.textContent = lbl;
    btn.dataset.day = day;
    btn.addEventListener('click', () => {
      historyFilterDate = day;
      picker.value = day;
      renderHistory(history);
    });
    tabs.appendChild(btn);
  });

  // Datepicker auf max/min setzen
  if (days.length) {
    picker.min = days[days.length - 1];
    picker.max = days[0];
  }
  if (historyFilterDate) picker.value = historyFilterDate;
}

function renderHistory(history) {
  const list = document.getElementById('history-list');

  // Filter anwenden
  let filtered;
  if (historyFilterDate === null) {
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    filtered = history.filter(e => e.time >= cutoff);
  } else {
    filtered = history.filter(e => toDateKey(new Date(e.time)) === historyFilterDate);
  }

  // Tabs aktiv markieren
  document.querySelectorAll('.hd-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.day === historyFilterDate || (!b.dataset.day && historyFilterDate === null));
  });

  if (!filtered.length) {
    list.innerHTML = '<p class="history-empty">Kein Verlauf für diesen Zeitraum.</p>';
    return;
  }

  list.innerHTML = '';
  let lastDateStr = '';
  filtered.forEach(entry => {
    const d       = new Date(entry.time);
    const dateStr = d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' });
    const timeStr = `${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}`;

    if (dateStr !== lastDateStr) {
      lastDateStr = dateStr;
      const sep = document.createElement('div');
      sep.className = 'history-date-sep';
      sep.textContent = dateStr;
      list.appendChild(sep);
    }

    let host = '';
    try { host = new URL(entry.url).hostname; } catch(_) { host = entry.url; }

    let durStr = '';
    if (entry.duration > 0) {
      durStr = entry.duration >= 60
        ? `${Math.floor(entry.duration/60)} Min. ${entry.duration%60} Sek.`
        : `${entry.duration} Sek.`;
    }

    const row = document.createElement('div');
    row.className = 'history-entry';
    row.innerHTML = `
      <img class="h-favicon" src="https://www.google.com/s2/favicons?domain=${host}&sz=20" alt="" onerror="this.style.visibility='hidden'">
      <div class="h-info">
        <div class="h-title">${escHtml(entry.title || entry.url)}</div>
        <div class="h-url">${escHtml(entry.url)}</div>
        ${durStr ? `<div class="h-duration">⏱ ${durStr}</div>` : ''}
      </div>
      <span class="h-time">${timeStr}</span>`;
    row.addEventListener('click', () => {
      parentPanel.classList.add('hidden');
      showBrowser(entry.url);
    });
    list.appendChild(row);
  });
}

async function loadParentHistory() {
  const history = await window.foxiAPI.getHistory();
  buildHistoryDateTabs(history);
  renderHistory(history);
}

// Datepicker manuell ändern
document.getElementById('history-date-picker').addEventListener('change', async e => {
  historyFilterDate = e.target.value || null;
  const history = await window.foxiAPI.getHistory();
  renderHistory(history);
});

document.getElementById('btn-clear-history').addEventListener('click', async () => {
  if (!confirm('Verlauf wirklich löschen?')) return;
  await window.foxiAPI.clearHistory();
  historyFilterDate = null;
  await loadParentHistory();
});

// ── Tab: Nutzungszeit ─────────────────────────────────────────────────────

const WD_OPTIONS = [
  { value: -1, label: 'Kein Limit' },
  { value: 30,  label: '30 Min.' },
  { value: 60,  label: '1 Std.' },
  { value: 90,  label: '1,5 Std.' },
  { value: 120, label: '2 Std.' },
  { value: 180, label: '3 Std.' },
];

function buildWdSelects() {
  document.querySelectorAll('.wd-select').forEach(sel => {
    if (sel.options.length === 0) {
      WD_OPTIONS.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.label;
        sel.appendChild(opt);
      });
    }
  });
}

async function loadParentTime() {
  loadScheduleSettings().catch(() => {});
  const settings  = await window.foxiAPI.getSettings();
  const usedSecs  = await window.foxiAPI.getUsageToday();
  const weekData  = await window.foxiAPI.getUsageWeek();
  const limitMins = settings.timeLimitMinutes || 0;

  document.getElementById('usage-today-val').textContent = fmtTime(usedSecs);
  document.getElementById('usage-limit-val').textContent = limitMins > 0 ? fmtTime(limitMins * 60) : 'Kein Limit';

  // Wochengraph
  const maxSecs = Math.max(...weekData.map(d => d.seconds), 1);
  const bars    = document.getElementById('chart-bars');
  const labels  = document.getElementById('chart-labels');
  bars.innerHTML = '';
  labels.innerHTML = '';
  const today = new Date().toISOString().slice(0,10);
  weekData.forEach(d => {
    const bar = document.createElement('div');
    bar.className = 'chart-bar' + (d.date === today ? ' today' : '');
    bar.style.height = Math.max(4, (d.seconds / maxSecs) * 76) + 'px';
    bar.title = `${fmtTime(d.seconds)}`;
    bars.appendChild(bar);
    const label = document.createElement('div');
    label.className = 'chart-label';
    label.textContent = new Date(d.date).toLocaleDateString('de-DE', {weekday:'short'});
    labels.appendChild(label);
  });

  // Limit-Slider
  const slider = document.getElementById('limit-range');
  slider.value = limitMins;
  updateLimitDisplay(limitMins);
  document.querySelectorAll('.preset-btn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.mins) === limitMins);
  });

  // Wochentag-Limits befüllen
  buildWdSelects();
  const weekLimits = settings.weekdayLimits || {};
  document.querySelectorAll('.wd-select').forEach(sel => {
    const day = parseInt(sel.dataset.day);
    sel.value = (weekLimits[day] !== undefined) ? weekLimits[day] : -1;
  });
}

function updateLimitDisplay(mins) {
  document.getElementById('limit-display').textContent = mins > 0 ? fmtTime(mins * 60) : 'Kein Limit';
}

document.getElementById('limit-range').addEventListener('input', e => {
  updateLimitDisplay(parseInt(e.target.value));
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
});

document.getElementById('limit-presets').addEventListener('click', e => {
  const btn = e.target.closest('.preset-btn');
  if (!btn) return;
  const mins = parseInt(btn.dataset.mins);
  document.getElementById('limit-range').value = mins;
  updateLimitDisplay(mins);
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b === btn));
});

document.getElementById('btn-save-limit').addEventListener('click', async () => {
  const mins = parseInt(document.getElementById('limit-range').value);
  const settings = await window.foxiAPI.getSettings();
  settings.timeLimitMinutes = mins;
  await window.foxiAPI.setSettings(settings);
  await loadParentTime();
  if (mins > 0) {
    const usedSecs = await window.foxiAPI.getUsageToday();
    if (usedSecs >= mins * 60) showTimeLimitPage();
  }
  alert(`Tages-Limit gespeichert: ${mins > 0 ? fmtTime(mins * 60) : 'Kein Limit'}`);
});

document.getElementById('btn-reset-today').addEventListener('click', async () => {
  if (!confirm('Heutigen Nutzungszähler wirklich zurücksetzen?')) return;
  await window.foxiAPI.resetUsageToday();
  timeLimitReached = false;
  await loadParentTime();
});

async function loadScheduleSettings() {
  const settings = await window.foxiAPI.getSettings();
  const sched = settings.schedule || {};
  document.getElementById('schedule-enabled').checked = !!sched.enabled;
  document.getElementById('schedule-from').value  = sched.from  || '07:00';
  document.getElementById('schedule-until').value = sched.until || '18:00';
}
document.getElementById('btn-save-schedule').addEventListener('click', async () => {
  const msg = document.getElementById('schedule-save-msg');
  const from  = document.getElementById('schedule-from').value;
  const until = document.getElementById('schedule-until').value;
  const enabled = document.getElementById('schedule-enabled').checked;
  if (enabled && (!from || !until || from === until)) {
    msg.style.color = '#FF5F57';
    msg.textContent = '⚠️ Bitte zwei unterschiedliche Uhrzeiten angeben.';
    msg.classList.remove('hidden');
    return;
  }
  const settings = await window.foxiAPI.getSettings();
  settings.schedule = { enabled, from: from || '07:00', until: until || '18:00' };
  await window.foxiAPI.setSettings(settings);
  await window.foxiAPI.resetScheduleOverride();
  msg.style.color = '';
  msg.textContent = enabled ? `✅ Gespeichert: Surfen erlaubt von ${from} bis ${until} Uhr` : '✅ Surfzeiten ausgeschaltet';
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 3000);
});

document.getElementById('btn-save-weekday-limits').addEventListener('click', async () => {
  const settings = await window.foxiAPI.getSettings();
  const weekdayLimits = {};
  document.querySelectorAll('.wd-select').forEach(sel => {
    const val = parseInt(sel.value);
    if (val >= 0) weekdayLimits[sel.dataset.day] = val;
  });
  settings.weekdayLimits = weekdayLimits;
  await window.foxiAPI.setSettings(settings);
  const msg = document.getElementById('weekday-save-msg');
  msg.textContent = '✅ Wochentag-Limits gespeichert!';
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 2500);
});

// Zeitlimit-Vorwarnung
const timeWarningBanner = document.getElementById('time-warning-banner');
let warningTimeout = null;
window.foxiAPI.onTimeWarning(({ remainingSeconds }) => {
  const mins = Math.ceil(remainingSeconds / 60);
  document.getElementById('time-warning-text').textContent =
    mins <= 1 ? 'Noch 1 Minute!' : `Noch ${mins} Minuten!`;
  timeWarningBanner.classList.remove('hidden');
  clearTimeout(warningTimeout);
  warningTimeout = setTimeout(() => timeWarningBanner.classList.add('hidden'), 8000);
});

// ── Tab: Favoriten-Editor ─────────────────────────────────────────────────

let editingFavorites = [];

function loadParentFavorites() {
  editingFavorites = currentFavorites.map(f => ({ ...f }));
  renderFavEditor();
}

function renderFavEditor() {
  const list = document.getElementById('fav-editor-list');
  list.innerHTML = '';
  editingFavorites.forEach((fav, idx) => {
    const row = document.createElement('div');
    row.className = 'fav-editor-row';
    row.innerHTML = `
      <span class="fav-editor-emoji">${fav.emoji || '🌐'}</span>
      <span class="fav-editor-name">${escHtml(fav.name)}</span>
      <span class="fav-editor-url">${escHtml(fav.url)}</span>
      <button type="button" class="fav-del-btn" data-idx="${idx}" title="Löschen">✕</button>`;
    list.appendChild(row);
  });
  list.querySelectorAll('.fav-del-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.idx);
      editingFavorites.splice(i, 1);
      renderFavEditor();
    });
  });
}

document.getElementById('btn-add-fav').addEventListener('click', () => {
  const name  = document.getElementById('new-fav-name').value.trim();
  const url   = document.getElementById('new-fav-url').value.trim();
  const emoji = document.getElementById('new-fav-emoji').value.trim() || '🌐';
  const errEl = document.getElementById('add-fav-error');

  if (!name) { showAddFavError('Bitte einen Namen eingeben.'); return; }
  if (!url)  { showAddFavError('Bitte eine Adresse eingeben.'); return; }

  const fullUrl = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  editingFavorites.push({ name, url: fullUrl, emoji, color: '#FF6B35' });
  renderFavEditor();
  document.getElementById('new-fav-name').value  = '';
  document.getElementById('new-fav-url').value   = '';
  document.getElementById('new-fav-emoji').value = '';
  errEl.classList.add('hidden');
});

function showAddFavError(msg) {
  const errEl = document.getElementById('add-fav-error');
  errEl.textContent = msg;
  errEl.classList.remove('hidden');
}

document.getElementById('btn-save-favorites').addEventListener('click', async () => {
  if (!editingFavorites.length) { alert('Bitte mindestens eine Seite behalten.'); return; }
  currentFavorites = editingFavorites.map(f => ({ ...f }));
  await window.foxiAPI.setFavorites(currentFavorites);
  renderFavGrid();
  alert('Startseite gespeichert!');
});

// ── Tab: PIN ändern ───────────────────────────────────────────────────────

document.getElementById('btn-save-pin').addEventListener('click', async () => {
  const current  = document.getElementById('pin-current').value;
  const newPin   = document.getElementById('pin-new').value;
  const confirm2 = document.getElementById('pin-confirm').value;
  const msgEl    = document.getElementById('pin-change-msg');

  const showMsg = (text, type) => {
    msgEl.textContent = text;
    msgEl.className = type;
    msgEl.classList.remove('hidden');
  };

  if (!current || !newPin || !confirm2) { showMsg('Bitte alle Felder ausfüllen.', 'error'); return; }
  if (!/^\d{4}$/.test(newPin))          { showMsg('Die PIN muss genau 4 Ziffern haben.', 'error'); return; }
  if (newPin !== confirm2)               { showMsg('Die neuen PINs stimmen nicht überein.', 'error'); return; }

  const ok = await window.foxiAPI.verifyPin(current);
  if (!ok) { showMsg('Die aktuelle PIN ist falsch.', 'error'); return; }

  const settings = await window.foxiAPI.getSettings();
  settings.pin = newPin;
  await window.foxiAPI.setSettings(settings);

  document.getElementById('pin-current').value = '';
  document.getElementById('pin-new').value     = '';
  document.getElementById('pin-confirm').value = '';
  showMsg('✓ PIN erfolgreich geändert!', 'success');
});

// ── PIN-Wiederherstellung: Einrichtung (im PIN-Tab) ───────────────────────
let recoveryState = { hasQuestion: false, question: '', hasEmail: false, emailMasked: '' };

async function loadRecoverySetup() {
  try {
    recoveryState = await window.foxiAPI.getRecoverySetup();
  } catch (_) { return; }
  const q = document.getElementById('rec-question');
  const e = document.getElementById('rec-email');
  if (q) q.value = recoveryState.question || '';
  if (e) e.value = ''; // Aus Datenschutz nicht die volle Mail vorbefüllen
  const emailField = document.getElementById('rec-email');
  if (emailField && recoveryState.hasEmail) emailField.placeholder = recoveryState.emailMasked + ' (hinterlegt)';
}

const btnSaveRecovery = document.getElementById('btn-save-recovery');
if (btnSaveRecovery) {
  btnSaveRecovery.addEventListener('click', async () => {
    const question = document.getElementById('rec-question').value.trim();
    const answer   = document.getElementById('rec-answer').value.trim();
    const email    = document.getElementById('rec-email').value.trim();
    const msg      = document.getElementById('rec-msg');
    const show = (t, ok) => { msg.textContent = t; msg.className = ok ? 'success' : 'error'; msg.classList.remove('hidden'); };

    // Nur senden was gefüllt ist; leere E-Mail nur senden, wenn Feld bewusst benutzt wurde
    const payload = {};
    if (question || answer) { payload.question = question; payload.answer = answer; }
    if (email) payload.email = email;
    if (!Object.keys(payload).length) { show('Bitte Frage/Antwort oder E-Mail eingeben.', false); return; }

    const res = await window.foxiAPI.saveRecoverySetup(payload);
    if (res.ok) {
      show('✓ Wiederherstellung gespeichert!', true);
      document.getElementById('rec-answer').value = '';
      await loadRecoverySetup();
    } else {
      show('❌ ' + (res.error || 'Fehler'), false);
    }
  });
}

// ── PIN vergessen: Reset-Overlay ──────────────────────────────────────────
const forgotOverlay = document.getElementById('forgot-overlay');

function forgotShowMsg(text, ok) {
  const m = document.getElementById('forgot-msg');
  m.textContent = text; m.className = ok ? 'ok' : 'err'; m.classList.remove('hidden');
}
function forgotResetView() {
  document.getElementById('forgot-msg').classList.add('hidden');
  document.getElementById('forgot-question-form').classList.add('hidden');
  document.getElementById('forgot-email-form').classList.add('hidden');
  document.getElementById('forgot-code-fields').classList.add('hidden');
  document.getElementById('forgot-methods').classList.remove('hidden');
  document.getElementById('forgot-back').classList.add('hidden');
  document.getElementById('forgot-intro').classList.remove('hidden');
  ['forgot-answer','forgot-newpin-q','forgot-newpin-q2','forgot-code','forgot-newpin-e','forgot-newpin-e2']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
}

async function openForgotOverlay() {
  forgotResetView();
  let setup = { hasQuestion: false, hasEmail: false, question: '', emailMasked: '' };
  try { setup = await window.foxiAPI.getRecoverySetup(); } catch (_) {}
  const mQ = document.getElementById('forgot-m-question');
  const mE = document.getElementById('forgot-m-email');
  mQ.disabled = !setup.hasQuestion;
  mE.disabled = !setup.hasEmail;
  mQ.style.opacity = setup.hasQuestion ? '1' : '.45';
  mE.style.opacity = setup.hasEmail ? '1' : '.45';
  document.getElementById('forgot-question-text').textContent = setup.question || '';
  document.getElementById('forgot-email-info').textContent = setup.hasEmail
    ? `Wir senden einen Code an ${setup.emailMasked}.`
    : 'Keine E-Mail hinterlegt.';
  if (!setup.hasQuestion && !setup.hasEmail) {
    forgotShowMsg('Es wurde noch keine Wiederherstellung eingerichtet. Standard-PIN ist 1234.', false);
  }
  forgotOverlay.classList.remove('hidden');
}
function closeForgotOverlay() { forgotOverlay.classList.add('hidden'); }

document.getElementById('pin-forgot-link').addEventListener('click', () => {
  closePinDialog();
  openForgotOverlay();
});
document.getElementById('forgot-close').addEventListener('click', closeForgotOverlay);
document.getElementById('forgot-back').addEventListener('click', forgotResetView);

function forgotSwitchTo(which) {
  document.getElementById('forgot-methods').classList.add('hidden');
  document.getElementById('forgot-intro').classList.add('hidden');
  document.getElementById('forgot-msg').classList.add('hidden');
  document.getElementById('forgot-back').classList.remove('hidden');
  document.getElementById('forgot-question-form').classList.toggle('hidden', which !== 'question');
  document.getElementById('forgot-email-form').classList.toggle('hidden', which !== 'email');
}
document.getElementById('forgot-m-question').addEventListener('click', () => forgotSwitchTo('question'));
document.getElementById('forgot-m-email').addEventListener('click', () => forgotSwitchTo('email'));

// Weg 1: Sicherheitsfrage → neue PIN
document.getElementById('forgot-submit-q').addEventListener('click', async () => {
  const answer = document.getElementById('forgot-answer').value.trim();
  const p1 = document.getElementById('forgot-newpin-q').value;
  const p2 = document.getElementById('forgot-newpin-q2').value;
  if (!answer) return forgotShowMsg('Bitte die Antwort eingeben.', false);
  if (!/^\d{4}$/.test(p1)) return forgotShowMsg('Neue PIN muss genau 4 Ziffern haben.', false);
  if (p1 !== p2) return forgotShowMsg('Die neuen PINs stimmen nicht überein.', false);
  const res = await window.foxiAPI.resetPinViaAnswer({ answer, newPin: p1 });
  if (res.ok) {
    forgotShowMsg('✓ Neue PIN gesetzt! Du kannst dich jetzt anmelden.', true);
    setTimeout(closeForgotOverlay, 1800);
  } else forgotShowMsg('❌ ' + (res.error || 'Fehler'), false);
});

// Weg 2: E-Mail-Code
document.getElementById('forgot-send-code').addEventListener('click', async () => {
  const btn = document.getElementById('forgot-send-code');
  btn.disabled = true; btn.textContent = '⏳ Sende…';
  const res = await window.foxiAPI.sendResetCode();
  btn.disabled = false; btn.textContent = '✉️ Code senden';
  if (res.ok) {
    document.getElementById('forgot-code-fields').classList.remove('hidden');
    forgotShowMsg(`✓ Code an ${res.emailMasked} gesendet. Bitte Postfach prüfen.`, true);
  } else forgotShowMsg('❌ ' + (res.error || 'Fehler'), false);
});
document.getElementById('forgot-submit-e').addEventListener('click', async () => {
  const code = document.getElementById('forgot-code').value.trim();
  const p1 = document.getElementById('forgot-newpin-e').value;
  const p2 = document.getElementById('forgot-newpin-e2').value;
  if (!code) return forgotShowMsg('Bitte den Code aus der E-Mail eingeben.', false);
  if (!/^\d{4}$/.test(p1)) return forgotShowMsg('Neue PIN muss genau 4 Ziffern haben.', false);
  if (p1 !== p2) return forgotShowMsg('Die neuen PINs stimmen nicht überein.', false);
  const res = await window.foxiAPI.resetPinViaCode({ code, newPin: p1 });
  if (res.ok) {
    forgotShowMsg('✓ Neue PIN gesetzt! Du kannst dich jetzt anmelden.', true);
    setTimeout(closeForgotOverlay, 1800);
  } else forgotShowMsg('❌ ' + (res.error || 'Fehler'), false);
});

// ── Tab: Kind-Profil ──────────────────────────────────────────────────────

let selectedAge = 'mittel';

async function loadParentProfile() {
  const settings = await window.foxiAPI.getSettings();
  selectedAge = settings.ageProfile || 'mittel';
  document.querySelectorAll('.age-card').forEach(card => {
    card.classList.toggle('selected', card.dataset.age === selectedAge);
  });
  document.getElementById('age-profile-note').classList.add('hidden');
}

document.getElementById('age-profile-cards').addEventListener('click', e => {
  const card = e.target.closest('.age-card');
  if (!card) return;
  selectedAge = card.dataset.age;
  document.querySelectorAll('.age-card').forEach(c => c.classList.toggle('selected', c === card));
  document.getElementById('age-profile-note').classList.remove('hidden');
});

document.getElementById('btn-save-profile').addEventListener('click', async () => {
  const settings = await window.foxiAPI.getSettings();
  const prevAge = settings.ageProfile || 'mittel';
  settings.ageProfile = selectedAge;
  await window.foxiAPI.setSettings(settings);

  applyAgeTheme(selectedAge);

  // Wenn Altersgruppe gewechselt → Favoriten auf Standard zurücksetzen
  if (prevAge !== selectedAge) {
    currentFavorites = [...AGE_PROFILES[selectedAge].favorites];
    await window.foxiAPI.setFavorites(currentFavorites);
    renderFavGrid();
  }
  document.getElementById('age-profile-note').classList.add('hidden');
  alert(`Profil gespeichert: ${AGE_PROFILES[selectedAge].label}`);
});

// ══════════════════════════════════════════════════════════════════════════
// HILFSFUNKTIONEN
// ══════════════════════════════════════════════════════════════════════════

function fmtTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (h > 0) return `${h} Std. ${m} Min.`;
  return `${m} Min.`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

// ══════════════════════════════════════════════════════════════════════════
// RECHTSKLICK-MENÜ
// ══════════════════════════════════════════════════════════════════════════

const ctxMenu     = document.getElementById('context-menu');
const ctxBackdrop = document.getElementById('ctx-backdrop');

function showCtxMenu(x, y, hasText, editable) {
  document.getElementById('ctx-copy').disabled    = !hasText;
  document.getElementById('ctx-paste').disabled   = !editable;
  document.getElementById('ctx-back').disabled    = !webview.canGoBack();
  document.getElementById('ctx-forward').disabled = !webview.canGoForward();

  ctxMenu.classList.remove('hidden');
  ctxBackdrop.classList.remove('hidden');

  // Menü bleibt innerhalb des Fensters
  const mw = ctxMenu.offsetWidth  || 180;
  const mh = ctxMenu.offsetHeight || 220;
  ctxMenu.style.left = (x + mw > window.innerWidth  ? x - mw : x) + 'px';
  ctxMenu.style.top  = (y + mh > window.innerHeight ? y - mh : y) + 'px';
}

function hideCtxMenu() {
  ctxMenu.classList.add('hidden');
  ctxBackdrop.classList.add('hidden');
}

// Rechtsklick: Position kommt vom Hauptprozess (screen.getCursorScreenPoint)
window.foxiAPI.onContextMenu(data => {
  if (isHome || emergencyActive || timeLimitReached) return;
  showCtxMenu(data.x, data.y, !!data.selectionText, !!data.isEditable);
});

// Menü-Aktionen – Webview muss Fokus haben für copy/paste
document.getElementById('ctx-copy').addEventListener('click', () => {
  hideCtxMenu(); webview.focus(); setTimeout(() => webview.copy(), 50);
});
document.getElementById('ctx-paste').addEventListener('click', () => {
  hideCtxMenu(); webview.focus(); setTimeout(() => webview.paste(), 50);
});
document.getElementById('ctx-print').addEventListener('click',   () => { hideCtxMenu(); webview.print(); });
document.getElementById('ctx-back').addEventListener('click',    () => { hideCtxMenu(); try { webview.goBack();    } catch(_){} });
document.getElementById('ctx-forward').addEventListener('click', () => { hideCtxMenu(); try { webview.goForward(); } catch(_){} });
document.getElementById('ctx-reload').addEventListener('click',  () => { hideCtxMenu(); try { webview.reload();    } catch(_){} });

// Backdrop-Klick schließt Menü (fängt auch Klicks im Webview ab)
ctxBackdrop.addEventListener('mousedown', hideCtxMenu);
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideCtxMenu(); });
webview.addEventListener('will-navigate', hideCtxMenu);

// ══════════════════════════════════════════════════════════════════════════
// AUTO-UPDATE & VERSION
// ══════════════════════════════════════════════════════════════════════════

const updateBanner        = document.getElementById('update-banner');
const updateProgressWrap  = document.getElementById('update-progress-wrap');
const updateProgressBar   = document.getElementById('update-progress-bar');
const updateProgressLabel = document.getElementById('update-progress-label');
const btnInstallUpdate    = document.getElementById('btn-install-update');

window.foxiAPI.onUpdateAvailable(info => {
  document.getElementById('update-text').textContent = `🦊 Update ${info.version} wird geladen…`;
  updateProgressWrap.classList.remove('hidden');
  btnInstallUpdate.classList.add('hidden');
  updateBanner.classList.remove('hidden');
});

window.foxiAPI.onUpdateProgress(data => {
  const pct = data.percent;
  updateProgressBar.style.width = `${pct}%`;
  const mb = (data.transferred / 1048576).toFixed(1);
  const total = (data.total / 1048576).toFixed(1);
  updateProgressLabel.textContent = `${pct}%`;
  document.getElementById('update-text').textContent = `🦊 Update – ${mb} / ${total} MB`;
});

window.foxiAPI.onPopupRequested(url => {
  openPinDialog(
    'Popup-Fenster öffnen?',
    'Eine Seite möchte ein neues Fenster öffnen.',
    () => { window.foxiAPI.allowPopup(url); }
  );
});

// Ein Link führt auf eine fremde Seite → Eltern-PIN verlangen, bevor gewechselt wird
window.foxiAPI.onNavNeedsPin(url => {
  let label = url;
  try { label = new URL(url).hostname.replace(/^www\./, ''); } catch (_) {}
  openPinDialog(
    'Mama oder Papa fragen!',
    `Neue Seite öffnen: ${label}`,
    () => { showBrowser(url); },
    () => {}
  );
});

window.foxiAPI.onPopupRedirect(url => {
  showBrowser(url);
});

window.foxiAPI.onUpdateDownloaded(info => {
  document.getElementById('update-text').textContent = info.autoInstallSeconds
    ? `✅ Update ${info.version} wird in ${info.autoInstallSeconds} s automatisch installiert…`
    : `✅ Update ${info.version} bereit!`;
  updateProgressBar.style.width = '100%';
  updateProgressLabel.textContent = '100%';
  setTimeout(() => {
    updateProgressWrap.classList.add('hidden');
    btnInstallUpdate.classList.remove('hidden');
  }, 600);
  updateBanner.classList.remove('hidden');
});

document.getElementById('btn-install-update').addEventListener('click', () => {
  window.foxiAPI.installUpdate();
});
document.getElementById('btn-update-later').addEventListener('click', () => {
  updateBanner.classList.add('hidden');
});

// Version im Eltern-Panel anzeigen
async function showVersionInPanel() {
  const v = await window.foxiAPI.getVersion();
  const el = document.getElementById('parent-version');
  if (el) el.textContent = `FoxiBrowser v${v}`;
}

document.getElementById('parent-website').addEventListener('click', (e) => {
  e.preventDefault();
  window.foxiAPI.openExternal('http://foxibrowser.de/');
});

document.getElementById('parent-scripthive').addEventListener('click', (e) => {
  e.preventDefault();
  window.foxiAPI.openExternal('https://www.scripthive.de/');
});

document.getElementById('btn-check-update').addEventListener('click', () => {
  window.foxiAPI.checkForUpdate();
  document.getElementById('update-text').textContent = '🔄 Suche nach Updates…';
  updateBanner.classList.remove('hidden');
  setTimeout(() => {
    if (document.getElementById('update-text').textContent.startsWith('🔄'))
      updateBanner.classList.add('hidden');
  }, 4000);
});

// ══════════════════════════════════════════════════════════════════════════
// FERNZUGRIFF (Remote Control)
// ══════════════════════════════════════════════════════════════════════════

const remoteCheckbox  = document.getElementById('remote-enabled-checkbox');
const remoteLabel     = document.getElementById('remote-toggle-label');
const remoteInfoBox   = document.getElementById('remote-info-box');
const remoteUrlText   = document.getElementById('remote-url-text');
const btnCopyRemote   = document.getElementById('btn-copy-remote-url');

async function loadRemoteStatus() {
  const status = await window.foxiAPI.getRemoteStatus();
  remoteCheckbox.checked = status.enabled;
  if (status.enabled) {
    remoteLabel.textContent = 'Fernzugriff aktiv';
    remoteInfoBox.classList.remove('hidden');
    remoteUrlText.textContent = `http://${status.ip}:${status.port}`;
  } else {
    remoteLabel.textContent = 'Fernzugriff deaktiviert';
    remoteInfoBox.classList.add('hidden');
  }
}

remoteCheckbox.addEventListener('change', async () => {
  const enabled = remoteCheckbox.checked;
  remoteCheckbox.disabled = true;
  const result = await window.foxiAPI.setRemoteEnabled(enabled);
  remoteCheckbox.disabled = false;
  if (enabled) {
    remoteLabel.textContent = 'Fernzugriff aktiv';
    remoteInfoBox.classList.remove('hidden');
    remoteUrlText.textContent = `http://${result.ip}:${result.port}`;
  } else {
    remoteLabel.textContent = 'Fernzugriff deaktiviert';
    remoteInfoBox.classList.add('hidden');
  }
});

btnCopyRemote.addEventListener('click', () => {
  navigator.clipboard.writeText(remoteUrlText.textContent).catch(() => {});
  btnCopyRemote.textContent = '✓';
  setTimeout(() => { btnCopyRemote.textContent = '📋'; }, 1500);
});

// Remote-Pause/Resume vom Hauptprozess empfangen
window.foxiAPI.onRemotePause(() => {
  timeLimitReached = true;
  showTimeLimitPage('pause');
});
window.foxiAPI.onScheduleLock(info => showTimeLimitPage('schedule', info));
window.foxiAPI.onScheduleUnlock(() => { if (!emergencyActive) applyTimeStatus(); });
window.foxiAPI.onRemoteResume(() => {
  // Nicht blind entsperren: Zeitlimit oder Notzustand können weiter aktiv sein
  applyTimeStatus();
});
window.foxiAPI.onRemoteFavoritesUpdated(favs => {
  currentFavorites = favs;
  renderFavGrid();
});
window.foxiAPI.onRemoteSetAge(async age => {
  applyAgeTheme(age);
  selectedAge = age;
  // Favoriten auf die Standard-Liste der neuen Altersgruppe setzen (wie beim lokalen Wechsel)
  if (AGE_PROFILES[age]) {
    currentFavorites = [...AGE_PROFILES[age].favorites];
    await window.foxiAPI.setFavorites(currentFavorites);
    renderFavGrid();
  }
  // Auswahl im Eltern-Panel (Profil-Tab) spiegeln, falls geöffnet
  document.querySelectorAll('.age-card').forEach(c => c.classList.toggle('selected', c.dataset.age === age));
});

// ── Chat-Overlay (Nachricht von Eltern) ──────────────────────────────────
(function initChat() {
  const overlay = document.createElement('div');
  overlay.id = 'chat-overlay';
  overlay.style.cssText = 'display:none;position:fixed;bottom:90px;right:24px;width:320px;height:380px;max-width:calc(100vw - 48px);z-index:9999;font-family:Nunito,sans-serif';

  const msgBox  = document.createElement('div');
  const input   = document.createElement('input');
  const sendBtn = document.createElement('button');

  // Nachrichten-Container
  msgBox.id = 'chat-overlay-msgs';
  msgBox.style.cssText = 'flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px';

  // Eingabe
  input.id = 'chat-overlay-input';
  input.type = 'text';
  input.placeholder = 'Antwort schreiben…';
  input.maxLength = 300;
  input.style.cssText = 'flex:1;background:#141414;color:#eee;border:1px solid #444;border-radius:10px;padding:8px 12px;font-size:.9rem;font-family:inherit;outline:none';
  input.addEventListener('keydown', e => { if (e.key === 'Enter') doSend(); });

  // Senden-Button
  sendBtn.textContent = '➤';
  sendBtn.style.cssText = 'background:#FF6B35;color:#fff;border:none;border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:1rem';
  sendBtn.addEventListener('click', doSend);

  // Overlay zusammenbauen
  const header = document.createElement('div');
  header.style.cssText = 'background:#FF6B35;padding:10px 16px;display:flex;align-items:center;justify-content:space-between';
  const title = document.createElement('span');
  title.style.cssText = 'color:#fff;font-weight:800;font-size:.95rem';
  title.textContent = '💬 Nachricht von Mama/Papa';
  const closeBtn = document.createElement('button');
  closeBtn.style.cssText = 'background:transparent;border:none;color:#fff;font-size:1.2rem;cursor:pointer;line-height:1';
  closeBtn.textContent = '✕';
  header.appendChild(title);
  header.appendChild(closeBtn);

  const footer = document.createElement('div');
  footer.style.cssText = 'padding:10px 14px;border-top:1px solid #333;display:flex;gap:8px';
  footer.appendChild(input);
  footer.appendChild(sendBtn);

  const card = document.createElement('div');
  card.style.cssText = 'background:#1e1e1e;border:2px solid #FF6B35;border-radius:18px;box-shadow:0 8px 32px rgba(0,0,0,.6);overflow:hidden;display:flex;flex-direction:column;height:100%';
  card.appendChild(header);
  card.appendChild(msgBox);
  card.appendChild(footer);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  // Badge-Button (sichtbar wenn Overlay geschlossen)
  const badge = document.createElement('button');
  badge.style.cssText = 'display:none;position:fixed;bottom:90px;right:24px;z-index:9998;background:#FF6B35;color:#fff;border:none;border-radius:50%;width:54px;height:54px;font-size:1.4rem;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.5)';
  badge.textContent = '💬';
  document.body.appendChild(badge);

  closeBtn.addEventListener('click', () => { overlay.style.display = 'none'; badge.style.display = ''; });
  badge.addEventListener('click',    () => { badge.style.display = 'none'; overlay.style.display = ''; scrollMsgs(); });

  function scrollMsgs() { msgBox.scrollTop = msgBox.scrollHeight; }

  function appendMsg(m) {
    const isParent = m.from === 'parent';
    const t = new Date(m.time);
    const ts = t.getHours() + ':' + String(t.getMinutes()).padStart(2,'0');
    const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;' + (isParent ? 'align-items:flex-start' : 'align-items:flex-end');
    wrap.innerHTML =
      '<div style="max-width:85%;background:' + (isParent ? '#FF6B35' : '#2a2a2a') + ';color:#fff;padding:8px 12px;border-radius:' +
      (isParent ? '14px 14px 14px 4px' : '14px 14px 4px 14px') +
      ';font-size:.88rem;line-height:1.4;word-break:break-word">' + esc(m.text) + '</div>' +
      '<span style="font-size:.7rem;color:#666;margin-top:2px">' + (isParent ? '👨 Eltern' : 'Du') + ' · ' + ts + '</span>';
    msgBox.appendChild(wrap);
    scrollMsgs();
  }

  // Nachrichten vom Elternteil kommen direkt per IPC (kein Polling nötig)
  window.foxiAPI.onChatMessage(msg => {
    appendMsg(msg);
    overlay.style.display = '';
    badge.style.display = 'none';
    scrollMsgs();
  });

  async function doSend() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.focus();
    // Sofort lokal anzeigen
    appendMsg({ from: 'child', text, time: Date.now() });
    // Per IPC an Hauptprozess → landet im chatMessages-Array, Fernzugriff sieht es per Polling
    await window.foxiAPI.childChatReply(text);
  }
})();

// Remote-Tab öffnen → Status laden
document.getElementById('parent-tabs').addEventListener('click', async e => {
  const btn = e.target.closest('.tab-btn[data-tab="remote"]');
  if (btn) await loadRemoteStatus();
}, true);

// ══════════════════════════════════════════════════════════════════════════
// START
// ══════════════════════════════════════════════════════════════════════════

loadFavorites();
// Vor dem ersten Rendern prüfen, ob das Tageslimit bereits erreicht ist (z.B. weil
// das Kind den Browser nach Ablauf der Zeit geschlossen und neu geöffnet hat) –
// sonst würde kurz die Startseite aufblitzen, bevor der 'time-limit-reached'-Push
// vom Hauptprozess eintrifft.
window.foxiAPI.getTimeStatus().then(status => {
  if (status && status.emergency) {
    showEmergency();
  } else if (status && status.blocked) {
    timeLimitReached = true;
    showTimeLimitPage(status.reason, { from: status.scheduleFrom });
  } else {
    showHome();
  }
}).catch(() => showHome());
showVersionInPanel();
checkDefaultBrowserPromptOnFirstRun();

// ── Standard-Browser-Vorschlag (einmalig beim allerersten Start) ───────────
async function checkDefaultBrowserPromptOnFirstRun() {
  try {
    const settings = await window.foxiAPI.getSettings();
    if (settings.defaultBrowserPromptShown) return;
    settings.defaultBrowserPromptShown = true;
    await window.foxiAPI.setSettings(settings);
    const isDefault = await window.foxiAPI.getDefaultBrowserStatus();
    if (!isDefault) {
      document.getElementById('default-browser-overlay').classList.remove('hidden');
    }
  } catch (_) {}
}
document.getElementById('dbp-set').addEventListener('click', async () => {
  await window.foxiAPI.setDefaultBrowser();
  document.getElementById('default-browser-overlay').classList.add('hidden');
});
document.getElementById('dbp-later').addEventListener('click', () => {
  document.getElementById('default-browser-overlay').classList.add('hidden');
});
