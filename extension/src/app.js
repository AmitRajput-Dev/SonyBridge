import { deviceHeroImagePath, SUPPORTED_DEVICES } from './devices.js';
import { APO_LABELS, Headphones } from './headphones.js';
import { BluetoothWrapper } from './protocol/bluetoothWrapper.js';
import {
  EQ_PRESET,
  ProtocolVersion,
  RecoverableError,
  V2Table2Command,
} from './protocol/constants.js';
import { protocolVersionFromPort, WebSerialTransport } from './protocol/webSerialTransport.js';

const EQ_PRESETS = [
  { label: 'Off', value: EQ_PRESET.OFF },
  { label: 'Bright', value: EQ_PRESET.BRIGHT },
  { label: 'Excited', value: EQ_PRESET.EXCITED },
  { label: 'Mellow', value: EQ_PRESET.MELLOW },
  { label: 'Relaxed', value: EQ_PRESET.RELAXED },
  { label: 'Vocal', value: EQ_PRESET.VOCAL },
  { label: 'Treble', value: EQ_PRESET.TREBLE_BOOST },
  { label: 'Bass', value: EQ_PRESET.BASS_BOOST },
  { label: 'Speech', value: EQ_PRESET.SPEECH },
  { label: 'Manual', value: EQ_PRESET.MANUAL },
];

const BAND_LABELS_5 = ['Clear Bass', '400 Hz', '1 kHz', '2.5 kHz', '6.3 kHz', '16 kHz'];
const BAND_LABELS_10 = [
  '31 Hz',
  '63 Hz',
  '125 Hz',
  '250 Hz',
  '500 Hz',
  '1 kHz',
  '2 kHz',
  '4 kHz',
  '8 kHz',
  '16 kHz',
];

const STORAGE_KEYS = {
  THEME: 'sonybridge_theme',
  MODEL: 'sonybridge_model',
};

const els = {
  connBadge: document.getElementById('conn-badge'),
  themeSelect: document.getElementById('theme-select'),
  popoutBtn: document.getElementById('popout-btn'),
  toastBar: document.getElementById('toast-bar'),
  toastMessage: document.getElementById('toast-message'),
  toastDismiss: document.getElementById('toast-dismiss'),

  connectView: document.getElementById('connect-view'),
  connectModelSelect: document.getElementById('connect-model-select'),
  connectBtn: document.getElementById('connect-btn'),
  reconnectBtn: document.getElementById('reconnect-btn'),
  serialUnsupported: document.getElementById('serial-unsupported'),

  dashboardView: document.getElementById('dashboard-view'),
  heroWrap: document.getElementById('hero-wrap'),
  heroImg: document.getElementById('hero-img'),
  deviceTitle: document.getElementById('device-title'),
  protocolPill: document.getElementById('protocol-pill'),
  activeModelSelect: document.getElementById('active-model-select'),
  disconnectBtn: document.getElementById('disconnect-btn'),

  batterySection: document.getElementById('battery-section'),
  singleBatteryBox: document.getElementById('single-battery-box'),
  singleBatteryValue: document.getElementById('single-battery-value'),
  dualBatteryBox: document.getElementById('dual-battery-box'),
  leftBatteryValue: document.getElementById('left-battery-value'),
  rightBatteryValue: document.getElementById('right-battery-value'),
  caseBatteryChip: document.getElementById('case-battery-chip'),
  caseBatteryValue: document.getElementById('case-battery-value'),
  codecBox: document.getElementById('codec-box'),
  codecValue: document.getElementById('codec-value'),
  firmwareBox: document.getElementById('firmware-box'),
  firmwareValue: document.getElementById('firmware-value'),

  asmModeBtns: Array.from(document.querySelectorAll('[data-asm-mode]')),
  asmLevelWrap: document.getElementById('asm-level-wrap'),
  asmLevelSlider: document.getElementById('asm-level-slider'),
  asmLevelVal: document.getElementById('asm-level-val'),
  focusVoiceRow: document.getElementById('focus-voice-row'),
  focusVoiceToggle: document.getElementById('focus-voice-toggle'),

  eqCard: document.getElementById('eq-card'),
  eqModeBadge: document.getElementById('eq-mode-badge'),
  eqPresetsGrid: document.getElementById('eq-presets-grid'),
  eqManualWrap: document.getElementById('eq-manual-wrap'),
  eqCurveFill: document.getElementById('eq-curve-fill'),
  eqCurveLine: document.getElementById('eq-curve-line'),
  eqSlidersList: document.getElementById('eq-sliders-list'),

  dseeCard: document.getElementById('dsee-card'),
  dseeToggle: document.getElementById('dsee-toggle'),

  featuresCard: document.getElementById('features-card'),
  apoRow: document.getElementById('apo-row'),
  apoSelect: document.getElementById('apo-select'),
  speakToChatRow: document.getElementById('speak-to-chat-row'),
  speakToChatToggle: document.getElementById('speak-to-chat-toggle'),
  adaptiveVolRow: document.getElementById('adaptive-vol-row'),
  adaptiveVolToggle: document.getElementById('adaptive-vol-toggle'),

  vptCard: document.getElementById('vpt-card'),
  soundPosSelect: document.getElementById('sound-pos-select'),
  vptSelect: document.getElementById('vpt-select'),

  multipointCard: document.getElementById('multipoint-card'),
  mpRefreshBtn: document.getElementById('mp-refresh-btn'),
  mpEnableRow: document.getElementById('mp-enable-row'),
  mpEnableToggle: document.getElementById('mp-enable-toggle'),
  mpPinRow: document.getElementById('mp-pin-row'),
  mpPinToggle: document.getElementById('mp-pin-toggle'),
  mpDevicesList: document.getElementById('mp-devices-list'),
  mpDiagDetails: document.getElementById('mp-diag-details'),
  mpDiagPre: document.getElementById('mp-diag-pre'),
};

const transport = new WebSerialTransport();
const bt = new BluetoothWrapper(transport);
const headphones = new Headphones(bt);

let pollTimer = null;
let pollTick = 0;
let pollingInFlight = false;
let asmDebounceTimer = null;
let eqDebounceTimer = null;
let toastTimer = null;
let lastGrantedPort = null;

// Storage helpers (safe even outside extension context)
async function getStored(key, fallback) {
  try {
    if (globalThis.chrome?.storage?.local) {
      const res = await chrome.storage.local.get(key);
      return res[key] ?? fallback;
    }
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

async function setStored(key, value) {
  try {
    if (globalThis.chrome?.storage?.local) {
      await chrome.storage.local.set({ [key]: value });
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors.
  }
}

function showToast(message, isInfo = false) {
  els.toastMessage.textContent = message;
  els.toastBar.classList.toggle('toast-info', isInfo);
  els.toastBar.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toastBar.classList.add('hidden');
  }, 5000);
}

function hideToast() {
  els.toastBar.classList.add('hidden');
}

function setConnectionStatus(status, detail = '') {
  els.connBadge.classList.remove('badge-muted', 'badge-connecting', 'badge-connected');
  if (status === 'connected') {
    els.connBadge.classList.add('badge-connected');
    els.connBadge.textContent = detail ? `Connected (${detail})` : 'Connected';
  } else if (status === 'connecting') {
    els.connBadge.classList.add('badge-connecting');
    els.connBadge.textContent = detail || 'Connecting…';
  } else {
    els.connBadge.classList.add('badge-muted');
    els.connBadge.textContent = 'Disconnected';
  }
}

function populateModelSelect(selectEl, selectedId) {
  selectEl.innerHTML = '';
  for (const dev of SUPPORTED_DEVICES) {
    const opt = document.createElement('option');
    opt.value = dev.id;
    opt.textContent = dev.label;
    if (dev.id === selectedId) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

function populateApoSelect() {
  els.apoSelect.innerHTML = '';
  APO_LABELS.forEach((label, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = label;
    els.apoSelect.appendChild(opt);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.themeSelect.value = theme;
}

async function refreshGrantedPorts() {
  try {
    const ports = await WebSerialTransport.getGrantedSonyPorts();
    lastGrantedPort = ports.length > 0 ? ports[0] : null;
    els.reconnectBtn.classList.toggle('hidden', !lastGrantedPort);
  } catch {
    lastGrantedPort = null;
    els.reconnectBtn.classList.add('hidden');
  }
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  pollingInFlight = false;
  pollTick = 0;
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    if (!bt.isConnected() || pollingInFlight) return;
    pollingInFlight = true;
    try {
      await headphones.requestAmbientState();
      pollTick += 1;
      if (bt.getProtocolVersion() === ProtocolVersion.V2 && pollTick % 10 === 0) {
        try {
          await headphones.requestBattery();
        } catch {
          // Best-effort battery refresh.
        }
      }
      renderState();
    } catch (err) {
      await handleProtocolError(err);
    } finally {
      pollingInFlight = false;
    }
  }, 1500);
}

async function handleProtocolError(err) {
  if (err instanceof RecoverableError && err.shouldDisconnect) {
    await disconnectSession(`Disconnected: ${err.message}`);
    return;
  }
  if (err?.message && !String(err.message).includes('timed out')) {
    showToast(err.message);
  }
}

async function disconnectSession(message = '') {
  stopPolling();
  if (asmDebounceTimer) clearTimeout(asmDebounceTimer);
  if (eqDebounceTimer) clearTimeout(eqDebounceTimer);
  await bt.disconnect();
  headphones.reset();

  setConnectionStatus('disconnected');
  els.dashboardView.classList.add('hidden');
  els.connectView.classList.remove('hidden');
  els.connectBtn.disabled = false;
  els.reconnectBtn.disabled = false;
  await refreshGrantedPorts();

  if (message) showToast(message);
}

async function connectToPort(port) {
  els.connectBtn.disabled = true;
  els.reconnectBtn.disabled = true;
  hideToast();
  setConnectionStatus('connecting', 'Opening RFCOMM…');

  try {
    const selectedModel = els.connectModelSelect.value;
    const modelEntry = SUPPORTED_DEVICES.find((d) => d.id === selectedModel);
    const detectedVersion = protocolVersionFromPort(port);
    const initialVersion = detectedVersion || modelEntry?.protocolHint || ProtocolVersion.V1;

    await bt.connect(port, { protocolVersionOverride: initialVersion });
    headphones.reset();
    headphones.setDeviceName(selectedModel);

    setConnectionStatus('connecting', 'Handshaking…');
    try {
      await headphones.initDevice();
    } catch (err) {
      // If port didn't report its UUID, fall back to the opposite protocol generation.
      if (!detectedVersion) {
        const fallback =
          bt.getProtocolVersion() === ProtocolVersion.V1
            ? ProtocolVersion.V2
            : ProtocolVersion.V1;
        bt.setProtocolVersion(fallback);
        await headphones.initDevice();
      } else {
        throw err;
      }
    }

    setConnectionStatus('connected', bt.getProtocolVersion());
    els.connectView.classList.add('hidden');
    els.dashboardView.classList.remove('hidden');
    els.activeModelSelect.value = selectedModel;
    renderState();

    // Progressive reads so primary controls appear immediately.
    try {
      await headphones.requestAmbientState();
      renderState();
    } catch {}

    try {
      await headphones.requestBattery();
      renderState();
    } catch {}

    try {
      await headphones.requestEqualizer();
      renderState();
    } catch {}

    try {
      await headphones.requestDsee();
      renderState();
    } catch {}

    try {
      await headphones.probeCapabilities();
      renderState();
    } catch {}

    if (bt.getProtocolVersion() === ProtocolVersion.V2) {
      try {
        await headphones.requestMultipoint();
        renderState();
      } catch {}
    }

    startPolling();
  } catch (err) {
    await disconnectSession(
      `Connection failed: ${err?.message || err}. Make sure your headphones are connected for audio in OS Bluetooth settings.`
    );
  }
}

function renderEqCurve(state) {
  const { tenBand, bands, clearBass } = state.eq;
  const values = tenBand
    ? bands.map((v) => ((v - 6) / 6) * 10)
    : [clearBass, ...bands.slice(0, 5)];

  const w = 320;
  const h = 76;
  const padX = 10;
  const padY = 10;
  const usableW = w - padX * 2;
  const midY = h / 2;
  const scaleY = (h / 2 - padY) / 10;

  const pts = values.map((val, idx) => {
    const x =
      values.length === 1
        ? w / 2
        : padX + (idx / (values.length - 1)) * usableW;
    const y = midY - val * scaleY;
    return [x, y];
  });

  if (pts.length === 0) return;

  let lineD = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = ((x0 + x1) / 2).toFixed(1);
    lineD += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }

  const last = pts[pts.length - 1];
  const fillD = `${lineD} L ${last[0].toFixed(1)} ${midY} L ${pts[0][0].toFixed(1)} ${midY} Z`;
  els.eqCurveLine.setAttribute('d', lineD);
  els.eqCurveFill.setAttribute('d', fillD);
}

function renderEqSliders(state) {
  const { tenBand, bands, clearBass } = state.eq;
  const count = tenBand ? bands.length : 6;
  const labels = tenBand ? BAND_LABELS_10 : BAND_LABELS_5;
  const min = tenBand ? 0 : -10;
  const max = tenBand ? 12 : 10;
  const values = tenBand ? bands : [clearBass, ...bands.slice(0, 5)];

  // Rebuild sliders only if band count/mode changed, otherwise update in place so dragging stays smooth.
  if (els.eqSlidersList.dataset.mode !== `${tenBand ? '10' : '6'}:${count}`) {
    els.eqSlidersList.innerHTML = '';
    els.eqSlidersList.dataset.mode = `${tenBand ? '10' : '6'}:${count}`;

    for (let i = 0; i < count; i++) {
      const row = document.createElement('div');
      row.className = 'eq-band-row';

      const lbl = document.createElement('span');
      lbl.textContent = labels[i] || `Band ${i + 1}`;

      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'slider';
      input.min = String(min);
      input.max = String(max);
      input.dataset.eqIndex = String(i);

      const valEl = document.createElement('span');
      valEl.className = 'eq-band-val';

      input.addEventListener('input', () => {
        const v = Number(input.value);
        valEl.textContent = tenBand ? String(v) : v > 0 ? `+${v}` : String(v);
        scheduleCustomEqWrite();
      });

      row.append(lbl, input, valEl);
      els.eqSlidersList.appendChild(row);
    }
  }

  const rows = els.eqSlidersList.querySelectorAll('.eq-band-row');
  rows.forEach((row, idx) => {
    const input = row.querySelector('input');
    const valEl = row.querySelector('.eq-band-val');
    const v = values[idx] ?? 0;
    if (document.activeElement !== input) {
      input.value = String(v);
    }
    const displayed = Number(input.value);
    valEl.textContent = tenBand
      ? String(displayed)
      : displayed > 0
        ? `+${displayed}`
        : String(displayed);
  });

  renderEqCurve(state);
}

function scheduleCustomEqWrite() {
  const tenBand = headphones.isTenBandEqualizer();
  const inputs = Array.from(els.eqSlidersList.querySelectorAll('input'));
  const vals = inputs.map((el) => Number(el.value));
  const state = headphones.getState();
  state.eq.bands = tenBand ? vals : vals.slice(1);
  if (!tenBand) state.eq.clearBass = vals[0] ?? 0;
  renderEqCurve(state);

  if (eqDebounceTimer) clearTimeout(eqDebounceTimer);
  eqDebounceTimer = setTimeout(async () => {
    try {
      if (tenBand) {
        await headphones.setEqualizerCustom(0, vals);
      } else {
        await headphones.setEqualizerCustom(vals[0] ?? 0, vals.slice(1, 6));
      }
    } catch (err) {
      await handleProtocolError(err);
    }
  }, 140);
}

function renderMultipoint(state) {
  const mp = state.multipoint;
  const visible =
    state.protocolVersion === ProtocolVersion.V2 &&
    (mp.hasPairedDevices || mp.hasPlaybackPinState || mp.hasMultipointSetting || mp.diagnostics);
  els.multipointCard.classList.toggle('hidden', !visible);
  if (!visible) return;

  els.mpEnableRow.classList.toggle('hidden', !mp.hasMultipointSetting);
  if (mp.hasMultipointSetting) {
    els.mpEnableToggle.checked = mp.multipointEnabled;
  }

  els.mpPinRow.classList.toggle('hidden', !mp.hasPlaybackPinState);
  if (mp.hasPlaybackPinState) {
    els.mpPinToggle.checked = mp.playbackPinned;
  }

  els.mpDevicesList.innerHTML = '';
  if (mp.hasPairedDevices) {
    for (const dev of mp.pairedDevices) {
      const row = document.createElement('div');
      row.className = 'mp-device-row';

      const info = document.createElement('div');
      info.className = 'mp-device-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'mp-device-name';
      nameEl.textContent = dev.name || dev.address;

      const addrEl = document.createElement('div');
      addrEl.className = 'mp-device-addr';
      const statusText =
        dev.slot === 0 ? 'Paired' : dev.playback ? 'Playing' : 'Connected';
      addrEl.textContent = `${dev.address} · ${statusText}`;

      info.append(nameEl, addrEl);
      row.appendChild(info);

      if (dev.slot !== 0 && !dev.playback && mp.hasPlaybackPinState) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-xs';
        btn.textContent = 'Switch';
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            const res = await headphones.switchPlaybackDevice(dev.address);
            if (res !== V2Table2Command.RESULT_SUCCESS && res !== V2Table2Command.RESULT_NO_CONFIRMATION) {
              showToast(`Source switch declined by headset (code ${res}).`);
            }
            await headphones.requestMultipoint();
            renderState();
          } catch (err) {
            await handleProtocolError(err);
          } finally {
            btn.disabled = false;
          }
        });
        row.appendChild(btn);
      } else if (dev.playback) {
        const pill = document.createElement('span');
        pill.className = 'pill';
        pill.textContent = 'Active';
        row.appendChild(pill);
      }

      els.mpDevicesList.appendChild(row);
    }
  }

  els.mpDiagDetails.classList.toggle('hidden', !mp.diagnostics);
  els.mpDiagPre.textContent = mp.diagnostics || '';
}

function renderState() {
  if (!bt.isConnected()) return;
  const state = headphones.getState();

  const modelEntry = SUPPORTED_DEVICES.find((d) => d.id === state.deviceName);
  els.deviceTitle.textContent = modelEntry && modelEntry.id ? modelEntry.label : 'Sony Headphones';
  els.protocolPill.textContent = state.protocolVersion;

  const heroPath = deviceHeroImagePath(state.deviceName);
  if (heroPath) {
    els.heroImg.src = heroPath;
    els.heroWrap.classList.remove('hidden');
  } else {
    els.heroWrap.classList.add('hidden');
  }

  // Battery / Codec / Firmware
  const hasAnyMeta =
    state.battery.hasBattery || state.features.hasCodec || state.features.hasFirmware;
  els.batterySection.classList.toggle('hidden', !hasAnyMeta);

  if (state.battery.hasDual) {
    els.singleBatteryBox.classList.add('hidden');
    els.dualBatteryBox.classList.remove('hidden');
    const fmtBud = (lvl, chg) => (lvl < 0 ? '--' : `${lvl}%${chg ? ' ⚡' : ''}`);
    els.leftBatteryValue.textContent = fmtBud(state.battery.left, state.battery.leftCharging);
    els.rightBatteryValue.textContent = fmtBud(state.battery.right, state.battery.rightCharging);
    els.caseBatteryChip.classList.toggle('hidden', state.battery.caseLevel < 0);
    if (state.battery.caseLevel >= 0) {
      els.caseBatteryValue.textContent = fmtBud(
        state.battery.caseLevel,
        state.battery.caseCharging
      );
    }
  } else if (state.battery.hasBattery && state.battery.level >= 0) {
    els.dualBatteryBox.classList.add('hidden');
    els.singleBatteryBox.classList.remove('hidden');
    els.singleBatteryValue.textContent = `${state.battery.level}%${state.battery.charging ? ' ⚡' : ''}`;
  } else {
    els.singleBatteryBox.classList.add('hidden');
    els.dualBatteryBox.classList.add('hidden');
  }

  els.codecBox.classList.toggle('hidden', !state.features.hasCodec);
  if (state.features.hasCodec) els.codecValue.textContent = state.features.codec;

  els.firmwareBox.classList.toggle('hidden', !state.features.hasFirmware);
  if (state.features.hasFirmware) els.firmwareValue.textContent = state.features.firmware;

  // Ambient Sound
  els.asmModeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.asmMode === state.ambient.mode);
  });
  const isAmbient = state.ambient.mode === 'ambient';
  els.asmLevelWrap.classList.toggle('hidden', !isAmbient);
  if (isAmbient) {
    const maxLevel = state.protocolVersion === ProtocolVersion.V2 ? 20 : 19;
    els.asmLevelSlider.max = String(maxLevel);
    const level = Math.max(1, Math.min(maxLevel, state.ambient.level || 10));
    if (document.activeElement !== els.asmLevelSlider) {
      els.asmLevelSlider.value = String(level);
    }
    els.asmLevelVal.textContent = String(els.asmLevelSlider.value);
    els.focusVoiceRow.classList.toggle('hidden', !state.ambient.focusOnVoiceAvailable);
    els.focusVoiceToggle.checked = state.ambient.focusOnVoice;
  }

  // Equalizer
  els.eqCard.classList.toggle('hidden', !state.eq.hasEqualizer);
  if (state.eq.hasEqualizer) {
    els.eqModeBadge.textContent = state.eq.tenBand ? '10-band (XM6)' : '5-band + Clear Bass';
    const presetButtons = els.eqPresetsGrid.querySelectorAll('.preset-btn');
    presetButtons.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.preset) === state.eq.preset);
    });
    const isManual = state.eq.preset === EQ_PRESET.MANUAL;
    els.eqManualWrap.classList.toggle('hidden', !isManual);
    if (isManual) {
      renderEqSliders(state);
    }
  }

  // DSEE
  els.dseeCard.classList.toggle('hidden', !state.dsee.hasDsee);
  if (state.dsee.hasDsee) {
    els.dseeToggle.checked = state.dsee.enabled;
  }

  // Features
  const hasFeatures =
    state.features.hasAutoPowerOff ||
    state.features.hasSpeakToChat ||
    state.features.hasAdaptiveVolume;
  els.featuresCard.classList.toggle('hidden', !hasFeatures);
  els.apoRow.classList.toggle('hidden', !state.features.hasAutoPowerOff);
  if (state.features.hasAutoPowerOff) {
    els.apoSelect.value = String(state.features.autoPowerOff);
  }
  els.speakToChatRow.classList.toggle('hidden', !state.features.hasSpeakToChat);
  if (state.features.hasSpeakToChat) {
    els.speakToChatToggle.checked = state.features.speakToChat;
  }
  els.adaptiveVolRow.classList.toggle('hidden', !state.features.hasAdaptiveVolume);
  if (state.features.hasAdaptiveVolume) {
    els.adaptiveVolToggle.checked = state.features.adaptiveVolume;
  }

  // VPT (v1)
  els.vptCard.classList.toggle('hidden', state.protocolVersion !== ProtocolVersion.V1);
  if (state.protocolVersion === ProtocolVersion.V1) {
    els.soundPosSelect.value = String(
      state.vpt.surroundPosition < 0 ? 0 : state.vpt.surroundPosition
    );
    els.vptSelect.value = String(state.vpt.vptType);
  }

  // Multipoint (v2)
  renderMultipoint(state);
}

async function flushAmbientChanges() {
  if (!bt.isConnected() || !headphones.isChanged()) return;
  try {
    await headphones.setChanges();
  } catch (err) {
    headphones.discardAmbientChanges();
    await handleProtocolError(err);
  }
  renderState();
}

function buildPresetGrid() {
  els.eqPresetsGrid.innerHTML = '';
  for (const preset of EQ_PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'preset-btn';
    btn.textContent = preset.label;
    btn.dataset.preset = String(preset.value);
    btn.addEventListener('click', async () => {
      try {
        await headphones.setEqualizerPreset(preset.value);
        renderState();
      } catch (err) {
        await handleProtocolError(err);
      }
    });
    els.eqPresetsGrid.appendChild(btn);
  }
}

function wireEvents() {
  transport.onDisconnect = (reason) => {
    disconnectSession(reason);
  };

  els.toastDismiss.addEventListener('click', hideToast);

  els.themeSelect.addEventListener('change', async () => {
    const theme = els.themeSelect.value;
    applyTheme(theme);
    await setStored(STORAGE_KEYS.THEME, theme);
  });

  els.popoutBtn.addEventListener('click', () => {
    if (globalThis.chrome?.tabs?.create && globalThis.chrome?.runtime?.getURL) {
      chrome.tabs.create({ url: chrome.runtime.getURL('panel.html?mode=tab') });
    } else {
      window.open('panel.html?mode=tab', '_blank');
    }
  });

  els.connectModelSelect.addEventListener('change', async () => {
    await setStored(STORAGE_KEYS.MODEL, els.connectModelSelect.value);
  });

  els.activeModelSelect.addEventListener('change', async () => {
    const model = els.activeModelSelect.value;
    headphones.setDeviceName(model);
    els.connectModelSelect.value = model;
    await setStored(STORAGE_KEYS.MODEL, model);
    renderState();
    try {
      await headphones.requestBattery();
      await headphones.requestEqualizer();
      renderState();
    } catch {}
  });

  els.connectBtn.addEventListener('click', async () => {
    try {
      // Must be the first async call in the click handler to preserve the transient user gesture.
      const port = await WebSerialTransport.requestSonyPort();
      await connectToPort(port);
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        showToast(err?.message || 'Bluetooth selection cancelled.');
      }
    }
  });

  els.reconnectBtn.addEventListener('click', async () => {
    if (!lastGrantedPort) return;
    await connectToPort(lastGrantedPort);
  });

  els.disconnectBtn.addEventListener('click', () => {
    disconnectSession('Disconnected.');
  });

  els.asmModeBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.asmMode;
      if (mode === 'off') {
        headphones.setAmbientSoundControl(false);
      } else if (mode === 'nc') {
        headphones.setAmbientSoundControl(true);
        headphones.setAsmLevel(0);
        headphones.setFocusOnVoice(false);
      } else {
        headphones.setAmbientSoundControl(true);
        const current = headphones.getState().ambient.level;
        headphones.setAsmLevel(current > 0 ? current : 10);
      }
      await flushAmbientChanges();
    });
  });

  els.asmLevelSlider.addEventListener('input', () => {
    const level = Number(els.asmLevelSlider.value);
    els.asmLevelVal.textContent = String(level);
    headphones.setAmbientSoundControl(true);
    headphones.setAsmLevel(level);
    if (asmDebounceTimer) clearTimeout(asmDebounceTimer);
    asmDebounceTimer = setTimeout(() => {
      flushAmbientChanges();
    }, 140);
  });

  els.focusVoiceToggle.addEventListener('change', async () => {
    headphones.setFocusOnVoice(els.focusVoiceToggle.checked);
    await flushAmbientChanges();
  });

  els.dseeToggle.addEventListener('change', async () => {
    try {
      await headphones.setDsee(els.dseeToggle.checked);
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  els.apoSelect.addEventListener('change', async () => {
    try {
      await headphones.setAutoPowerOff(Number(els.apoSelect.value));
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  els.speakToChatToggle.addEventListener('change', async () => {
    try {
      await headphones.setSpeakToChat(els.speakToChatToggle.checked);
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  els.adaptiveVolToggle.addEventListener('change', async () => {
    try {
      await headphones.setAdaptiveVolume(els.adaptiveVolToggle.checked);
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  els.soundPosSelect.addEventListener('change', async () => {
    headphones.setVptType(0);
    headphones.setSurroundPosition(Number(els.soundPosSelect.value));
    await flushAmbientChanges();
  });

  els.vptSelect.addEventListener('change', async () => {
    headphones.setSurroundPosition(0);
    headphones.setVptType(Number(els.vptSelect.value));
    await flushAmbientChanges();
  });

  els.mpRefreshBtn.addEventListener('click', async () => {
    els.mpRefreshBtn.disabled = true;
    try {
      await headphones.requestMultipoint();
      renderState();
    } catch (err) {
      await handleProtocolError(err);
    } finally {
      els.mpRefreshBtn.disabled = false;
    }
  });

  els.mpEnableToggle.addEventListener('change', async () => {
    try {
      await headphones.setMultipoint(els.mpEnableToggle.checked);
      await headphones.requestMultipoint();
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  els.mpPinToggle.addEventListener('change', async () => {
    try {
      await headphones.setPlaybackPinned(els.mpPinToggle.checked);
      await headphones.requestMultipoint();
    } catch (err) {
      await handleProtocolError(err);
    }
    renderState();
  });

  if (WebSerialTransport.isSupported()) {
    navigator.serial.addEventListener('connect', refreshGrantedPorts);
    navigator.serial.addEventListener('disconnect', refreshGrantedPorts);
  }
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'tab') {
    els.popoutBtn.classList.add('hidden');
  }

  const savedTheme = await getStored(STORAGE_KEYS.THEME, 'refined-dark');
  applyTheme(savedTheme);

  const savedModel = await getStored(STORAGE_KEYS.MODEL, '');
  populateModelSelect(els.connectModelSelect, savedModel);
  populateModelSelect(els.activeModelSelect, savedModel);
  populateApoSelect();
  buildPresetGrid();

  if (!WebSerialTransport.isSupported()) {
    els.serialUnsupported.classList.remove('hidden');
    els.connectBtn.disabled = true;
  }

  wireEvents();
  await refreshGrantedPorts();
}

init();
