'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('foxiAPI', {
  // Navigation
  navigate:       (url)     => ipcRenderer.invoke('navigate', url),
  // Fenster
  minimize:       ()        => ipcRenderer.send('window-minimize'),
  maximize:       ()        => ipcRenderer.send('window-maximize'),
  close:          ()        => ipcRenderer.send('window-close'),
  // Favoriten
  getFavorites:   ()        => ipcRenderer.invoke('get-favorites'),
  setFavorites:   (favs)    => ipcRenderer.invoke('set-favorites', favs),
  // Einstellungen
  getSettings:    ()        => ipcRenderer.invoke('get-settings'),
  setSettings:    (s)       => ipcRenderer.invoke('set-settings', s),
  verifyPin:      (pin)     => ipcRenderer.invoke('verify-pin', pin),
  // Standard-Browser
  getDefaultBrowserStatus: () => ipcRenderer.invoke('get-default-browser-status'),
  setDefaultBrowser:       () => ipcRenderer.invoke('set-default-browser'),
  // PIN-Wiederherstellung
  getRecoverySetup:   ()        => ipcRenderer.invoke('get-recovery-setup'),
  saveRecoverySetup:  (data)    => ipcRenderer.invoke('save-recovery-setup', data),
  resetPinViaAnswer:  (data)    => ipcRenderer.invoke('reset-pin-via-answer', data),
  sendResetCode:      ()        => ipcRenderer.invoke('send-reset-code'),
  resetPinViaCode:    (data)    => ipcRenderer.invoke('reset-pin-via-code', data),
  // Verlauf
  addHistory:           (entry)  => ipcRenderer.invoke('add-history', entry),
  updateHistoryDuration:(data)   => ipcRenderer.invoke('update-history-duration', data),
  getHistory:     ()        => ipcRenderer.invoke('get-history'),
  clearHistory:   ()        => ipcRenderer.invoke('clear-history'),
  // Nutzungszeit
  getUsageToday:  ()        => ipcRenderer.invoke('get-usage-today'),
  getTimeStatus:  ()        => ipcRenderer.invoke('get-time-status'),
  getUsageWeek:   ()        => ipcRenderer.invoke('get-usage-week'),
  resetUsageToday:()        => ipcRenderer.invoke('reset-usage-today'),
  unlockChild:    ()        => ipcRenderer.invoke('unlock-child'),
  clearEmergency: (pin)     => ipcRenderer.invoke('clear-emergency', pin),
  reportView:     (view)    => ipcRenderer.send('report-view', view),
  onEmergencyLock:(cb)      => ipcRenderer.on('emergency-lock', () => cb()),
  onScheduleLock: (cb)      => ipcRenderer.on('schedule-lock', (_, info) => cb(info || {})),
  onScheduleUnlock:(cb)     => ipcRenderer.on('schedule-unlock', () => cb()),
  resetScheduleOverride: () => ipcRenderer.invoke('reset-schedule-override'),
  // App-Version
  getVersion:     ()        => ipcRenderer.invoke('get-version'),
  // Update
  checkForUpdate: ()        => ipcRenderer.invoke('check-for-update'),
  installUpdate:  ()        => ipcRenderer.send('install-update'),
  openExternal:   (url)     => ipcRenderer.send('open-external', url),
  allowPopup:     (url)     => ipcRenderer.send('allow-popup', url),
  createBugReport:(data)    => ipcRenderer.invoke('create-bug-report', data),
  onPopupRedirect:(cb)      => ipcRenderer.on('popup-redirect', (_, url) => cb(url)),
  // Events vom Hauptprozess
  onContextMenu:      (cb)  => ipcRenderer.on('context-menu-at', (_, d) => cb(d)),
  onBlocked:          (cb)  => ipcRenderer.on('navigation-blocked', (_, d) => cb(d)),
  onTimeUpdate:       (cb)  => ipcRenderer.on('time-update', (_, d) => cb(d)),
  onTimeLimitReached: (cb)  => ipcRenderer.on('time-limit-reached', () => cb()),
  onTimeWarning:      (cb)  => ipcRenderer.on('time-warning', (_, d) => cb(d)),
  onUpdateAvailable:  (cb)  => ipcRenderer.on('update-available', (_, info) => cb(info)),
  onUpdateProgress:   (cb)  => ipcRenderer.on('update-progress', (_, data) => cb(data)),
  onUpdateDownloaded: (cb)  => ipcRenderer.on('update-downloaded', (_, info) => cb(info)),
  onPopupRequested:   (cb)  => ipcRenderer.on('popup-requested', (_, url) => cb(url)),
  onNavNeedsPin:      (cb)  => ipcRenderer.on('nav-needs-pin', (_, url) => cb(url)),
  // Remote Control
  getRemoteStatus:    ()        => ipcRenderer.invoke('get-remote-status'),
  setRemoteEnabled:   (enabled) => ipcRenderer.invoke('set-remote-enabled', enabled),
  onRemotePause:      (cb)  => ipcRenderer.on('remote-pause', () => cb()),
  onRemoteResume:     (cb)  => ipcRenderer.on('remote-resume', () => cb()),
  onRemoteSetAge:     (cb)  => ipcRenderer.on('remote-set-age', (_, age) => cb(age)),
  onRemoteFavoritesUpdated: (cb) => ipcRenderer.on('remote-favorites-updated', (_, favs) => cb(favs)),
  reportChildNav:     (url, title) => ipcRenderer.send('child-navigated', { url, title }),
  // Chat
  onChatMessage:      (cb)  => ipcRenderer.on('chat-message', (_, msg) => cb(msg)),
  childChatReply:     (txt) => ipcRenderer.invoke('child-chat-reply', txt),
});
