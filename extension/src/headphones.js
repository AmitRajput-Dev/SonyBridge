import {
  ASM_ID,
  ASM_SETTING_TYPE,
  DATA_TYPE,
  EQ_PRESET,
  MINIMUM_VOICE_FOCUS_STEP,
  NC_ASM_EFFECT,
  NC_ASM_SETTING_TYPE,
  NC_ASM_SETTING_TYPE_V2,
  NC_DUAL_SINGLE_VALUE,
  ProtocolVersion,
  RecoverableError,
  SOUND_POSITION_PRESET,
  V1Command,
  V2Command,
  V2Table2Command,
  VPT_INQUIRED_TYPE,
} from './protocol/constants.js';
import {
  serializeNcAndAsmSetting,
  serializeNcAndAsmSettingV2,
  serializeVptSetting,
} from './protocol/serializer.js';

const APO_CODES = [
  [0x11, 0x00],
  [0x00, 0x00],
  [0x01, 0x01],
  [0x02, 0x02],
  [0x03, 0x03],
  [0x10, 0x00],
];

export const APO_LABELS = [
  'Off',
  'After 5 min',
  'After 30 min',
  'After 1 hour',
  'After 3 hours',
  'When taken off',
];

function apoIndexFromCode(c0, c1) {
  for (let i = 0; i < APO_CODES.length; i++) {
    if (APO_CODES[i][0] === c0 && APO_CODES[i][1] === c1) return i;
  }
  return 0;
}

function codecName(code) {
  switch (code) {
    case 0x01:
      return 'SBC';
    case 0x02:
      return 'AAC';
    case 0x10:
      return 'LDAC';
    case 0x20:
      return 'aptX';
    case 0x21:
      return 'aptX HD';
    default:
      return '';
  }
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function hexString(bytes) {
  return Array.from(bytes, (b) => (b & 0xff).toString(16).padStart(2, '0')).join(' ');
}

function decodeAscii(bytes) {
  return String.fromCharCode(...bytes);
}

/**
 * Parses 37 <type> <count> { <address, 17 ASCII> <slot> [<cod, 3 bytes BE>] <nameLen> <name> } x count <playbackSlot>
 */
export function parsePairedDevices(resp, withClassOfDevice) {
  if (!resp || resp.length < 4) return null;
  let pos = 2;
  const count = resp[pos++];
  const devices = [];

  for (let i = 0; i < count; i++) {
    const fixed = V2Table2Command.BT_ADDRESS_LENGTH + 1 + (withClassOfDevice ? 3 : 0) + 1;
    if (pos + fixed > resp.length) return null;

    const address = decodeAscii(resp.slice(pos, pos + V2Table2Command.BT_ADDRESS_LENGTH));
    pos += V2Table2Command.BT_ADDRESS_LENGTH;
    const slot = resp[pos++];

    let classOfDevice = -1;
    if (withClassOfDevice) {
      classOfDevice = (resp[pos] << 16) | (resp[pos + 1] << 8) | resp[pos + 2];
      pos += 3;
    }

    const nameLength = resp[pos++];
    if (pos + nameLength > resp.length) return null;
    const name = new TextDecoder().decode(resp.slice(pos, pos + nameLength));
    pos += nameLength;

    devices.push({
      address,
      name,
      slot,
      classOfDevice,
      playback: false,
    });
  }

  if (pos + 1 !== resp.length) return null;
  const playbackSlot = resp[pos];
  for (const device of devices) {
    device.playback = device.slot !== 0 && device.slot === playbackSlot;
  }
  return devices;
}

export class Headphones {
  constructor(conn) {
    this._conn = conn;
    this.reset();
  }

  reset() {
    this._ambientSoundControl = { current: false, desired: false };
    this._focusOnVoice = { current: false, desired: false };
    this._asmLevel = { current: 0, desired: 0 };
    this._ncAsmSettingType = NC_ASM_SETTING_TYPE.DUAL_SINGLE_OFF;
    this._asmSettingType = ASM_SETTING_TYPE.LEVEL_ADJUSTMENT;
    this._surroundPosition = {
      current: SOUND_POSITION_PRESET.OUT_OF_RANGE,
      desired: SOUND_POSITION_PRESET.OFF,
    };
    this._vptType = { current: 0, desired: 0 };

    this._deviceName = '';
    this._detectedXm6 = false;

    this._batteryLevel = -1;
    this._hasBattery = false;
    this._batteryCharging = false;
    this._hasDualBattery = false;
    this._batteryLeft = -1;
    this._batteryRight = -1;
    this._batteryCase = -1;
    this._batteryLeftCharging = false;
    this._batteryRightCharging = false;
    this._batteryCaseCharging = false;

    this._eqPreset = EQ_PRESET.OFF;
    this._hasEqualizer = false;
    this._eqBands = [0, 0, 0, 0, 0];
    this._eqClearBass = 0;

    this._dsee = false;
    this._hasDsee = false;

    this._hasAutoPowerOff = false;
    this._autoPowerOff = 0;
    this._hasFirmware = false;
    this._firmware = '';
    this._hasCodec = false;
    this._codec = '';
    this._hasSpeakToChat = false;
    this._speakToChat = false;
    this._hasAdaptiveVolume = false;
    this._adaptiveVolume = false;

    this._initReply = new Uint8Array(0);
    this._table2Supported = false;
    this._table2FunctionsRead = false;
    this._table2Functions = [];
    this._hasPairedDevices = false;
    this._pairedDevices = [];
    this._hasPlaybackPinState = false;
    this._playbackPinned = false;
    this._multipointSlotSearched = false;
    this._multipointSlot = -1;
    this._hasMultipointSetting = false;
    this._multipointEnabled = false;
    this._multipointDiscoveryLog = '';
    this._multipointWriteLog = '';
    this._multipointDiagnostics = '';
  }

  setDeviceName(name) {
    this._deviceName = name || '';
  }

  getDeviceName() {
    return this._deviceName;
  }

  _looksLikeEarbuds() {
    const lower = this._deviceName.toLowerCase();
    return lower.includes('wf-') || lower.includes('linkbuds');
  }

  _isWh1000Xm6() {
    if (this._detectedXm6) return true;
    const lower = this._deviceName.toLowerCase();
    return lower.includes('wh-1000xm6') || lower.includes('wh1000xm6');
  }

  isTenBandEqualizer() {
    return this._conn.getProtocolVersion() === ProtocolVersion.V2 && this._isWh1000Xm6();
  }

  async initDevice() {
    const isV1 = this._conn.getProtocolVersion() === ProtocolVersion.V1;
    const resp = await this._conn.sendCommandAndReadResponse(
      [isV1 ? V1Command.INIT_REQUEST : V2Command.INIT_REQUEST, 0x00],
      isV1 ? V1Command.INIT_REPLY : V2Command.INIT_REPLY
    );
    this._initReply = resp;
    this._table2Supported =
      !isV1 &&
      resp.length > V2Command.INIT_REPLY_TABLE2_INDEX &&
      resp[V2Command.INIT_REPLY_TABLE2_INDEX] === 0x00;
  }

  async _requestDualBattery(subType) {
    let resp;
    try {
      resp = await this._conn.sendCommandAndReadResponse(
        [V2Command.BATTERY_GET, subType],
        V2Command.BATTERY_RET,
        subType
      );
    } catch {
      return false;
    }
    if (resp.length < 6) return false;

    const left = resp[2];
    const right = resp[4];
    this._hasDualBattery = true;
    this._hasBattery = true;
    this._batteryLeft = left > 0 ? left : -1;
    this._batteryRight = right > 0 ? right : -1;
    this._batteryLeftCharging = resp[3] === 1;
    this._batteryRightCharging = resp[5] === 1;

    if (this._batteryLeft >= 0 && this._batteryRight >= 0) {
      this._batteryLevel = Math.min(this._batteryLeft, this._batteryRight);
    } else {
      this._batteryLevel = Math.max(this._batteryLeft, this._batteryRight);
    }
    this._batteryCharging = this._batteryLeftCharging || this._batteryRightCharging;
    return true;
  }

  async _requestSingleBattery(subType) {
    let resp;
    try {
      resp = await this._conn.sendCommandAndReadResponse(
        [V2Command.BATTERY_GET, subType],
        V2Command.BATTERY_RET,
        subType
      );
    } catch {
      return null;
    }
    if (resp.length < 4) return null;
    return {
      level: resp[2],
      charging: resp[3] === 1,
    };
  }

  async requestBattery() {
    if (this._conn.getProtocolVersion() === ProtocolVersion.V1) {
      const resp = await this._conn.sendCommandAndReadResponse(
        [V1Command.BATTERY_GET, 0x00],
        V1Command.BATTERY_RET,
        0x00
      );
      if (resp.length < 4) throw new Error('Invalid v1 battery response');
      this._batteryLevel = resp[2];
      this._batteryCharging = resp[3] === 1;
      this._hasBattery = true;
      return;
    }

    const tryDual = async () => {
      if (
        (await this._requestDualBattery(V2Command.BATTERY_SUB_DUAL)) ||
        (await this._requestDualBattery(V2Command.BATTERY_SUB_DUAL2))
      ) {
        const caseRes = await this._requestSingleBattery(V2Command.BATTERY_SUB_CASE);
        if (caseRes && caseRes.level > 0) {
          this._batteryCase = caseRes.level;
          this._batteryCaseCharging = caseRes.charging;
        }
        return true;
      }
      return false;
    };

    if (this._looksLikeEarbuds()) {
      if (await tryDual()) return;
    }

    const single = await this._requestSingleBattery(V2Command.BATTERY_SUB_SINGLE);
    if (single) {
      this._batteryLevel = single.level;
      this._batteryCharging = single.charging;
      this._hasBattery = true;
      return;
    }

    if (!this._looksLikeEarbuds()) {
      await tryDual();
    }
  }

  async requestEqualizer() {
    const isV1 = this._conn.getProtocolVersion() === ProtocolVersion.V1;
    if (!isV1 && this._isWh1000Xm6()) {
      const resp = await this._conn.sendCommandAndReadResponse(
        [V2Command.EQ_GET, V2Command.EQ_TEN_BAND],
        V2Command.EQ_RET,
        V2Command.EQ_TEN_BAND
      );
      if (resp.length < 4) return;
      const count = resp[3];
      if (resp.length < 4 + count) return;
      this._eqPreset = resp[2];
      this._hasEqualizer = true;
      this._eqClearBass = 0;
      this._eqBands = Array.from(resp.slice(4, 4 + count));
      return;
    }

    const subtype = isV1 ? 0x01 : 0x00;
    const resp = await this._conn.sendCommandAndReadResponse(
      [isV1 ? V1Command.EQ_GET : V2Command.EQ_GET, subtype],
      isV1 ? V1Command.EQ_RET : V2Command.EQ_RET,
      subtype
    );
    if (resp.length >= 3) {
      const rawPreset = resp[2];
      this._eqPreset =
        isV1 && rawPreset === V1Command.MANUAL_EQ ? EQ_PRESET.MANUAL : rawPreset;
      this._hasEqualizer = true;
      if (resp.length >= 10) {
        this._eqClearBass = resp[4] - 10;
        const bands = [];
        for (let i = 0; i < 5; i++) {
          bands.push(resp[5 + i] - 10);
        }
        this._eqBands = bands;
      }
    }
  }

  async setEqualizerPreset(preset) {
    if (!this._hasEqualizer) throw new Error('Equalizer capability has not been confirmed');
    const isV1 = this._conn.getProtocolVersion() === ProtocolVersion.V1;
    let rawPreset = preset;
    if (isV1 && preset === EQ_PRESET.MANUAL) rawPreset = V1Command.MANUAL_EQ;

    const subtype = isV1 ? 0x01 : this._isWh1000Xm6() ? V2Command.EQ_TEN_BAND : 0x00;
    await this._conn.sendCommand([
      isV1 ? V1Command.EQ_SET : V2Command.EQ_SET,
      subtype,
      rawPreset,
      0x00,
    ]);
    this._eqPreset = preset;

    try {
      await this.requestEqualizer();
    } catch {
      // Write succeeded; keep preset even if read-back times out.
    }
  }

  async setEqualizerCustom(clearBass, bands) {
    if (!this._hasEqualizer) throw new Error('Equalizer capability has not been confirmed');
    const isV1 = this._conn.getProtocolVersion() === ProtocolVersion.V1;

    if (!isV1 && this._isWh1000Xm6()) {
      const raw = bands.map((b) => clamp(b, 0, 12));
      await this._conn.sendCommand([
        V2Command.EQ_SET,
        V2Command.EQ_TEN_BAND,
        EQ_PRESET.MANUAL,
        raw.length,
        ...raw,
      ]);
      this._eqPreset = EQ_PRESET.MANUAL;
      this._eqBands = raw;
      return;
    }

    const encode = (v) => clamp(v, -10, 10) + 10;
    const cmd = [
      isV1 ? V1Command.EQ_SET : V2Command.EQ_SET,
      isV1 ? 0x01 : 0x00,
      isV1 ? V1Command.MANUAL_EQ : EQ_PRESET.MANUAL,
      0x06,
      encode(clearBass),
    ];
    for (let i = 0; i < 5; i++) {
      cmd.push(encode(i < bands.length ? bands[i] : 0));
    }
    await this._conn.sendCommand(cmd);

    this._eqPreset = EQ_PRESET.MANUAL;
    this._eqClearBass = clamp(clearBass, -10, 10);
    this._eqBands = Array.from({ length: 5 }, (_, i) =>
      clamp(i < bands.length ? bands[i] : 0, -10, 10)
    );
  }

  async requestDsee() {
    const isV1 = this._conn.getProtocolVersion() === ProtocolVersion.V1;
    const subtype = isV1 ? 0x02 : 0x01;
    const resp = await this._conn.sendCommandAndReadResponse(
      [isV1 ? V1Command.DSEE_GET : V2Command.DSEE_GET, subtype],
      isV1 ? V1Command.DSEE_RET : V2Command.DSEE_RET,
      subtype
    );
    if ((!isV1 && resp.length >= 3) || (isV1 && resp.length >= 4)) {
      this._dsee = resp[isV1 ? 3 : 2] !== 0;
      this._hasDsee = true;
    }
  }

  async setDsee(enabled) {
    if (!this._hasDsee) throw new Error('DSEE capability has not been confirmed');
    if (this._conn.getProtocolVersion() === ProtocolVersion.V1) {
      await this._conn.sendCommand([V1Command.DSEE_SET, 0x02, 0x00, enabled ? 0x01 : 0x00]);
    } else {
      await this._conn.sendCommand([V2Command.DSEE_SET, 0x01, enabled ? 0x01 : 0x00]);
    }
    this._dsee = Boolean(enabled);
  }

  async requestAmbientState() {
    const version = this._conn.getProtocolVersion();
    if (version === ProtocolVersion.V2) {
      let inquired = this._isWh1000Xm6() ? V2Command.NCASM_TYPE_XM6 : V2Command.NCASM_TYPE;
      let resp = await this._conn.sendCommandAndReadResponse([0x66, inquired], 0x67, inquired);

      // Auto-detect WH-1000XM6 if 0x17 answers all zeros (byte[2] !== 0x01) even without a device name hint.
      if (!this._isWh1000Xm6() && resp.length >= 7 && resp[2] !== 0x01) {
        try {
          const xm6Resp = await this._conn.sendCommandAndReadResponse(
            [0x66, V2Command.NCASM_TYPE_XM6],
            0x67,
            V2Command.NCASM_TYPE_XM6
          );
          if (xm6Resp.length >= 7 && xm6Resp[2] === 0x01) {
            this._detectedXm6 = true;
            resp = xm6Resp;
          }
        } catch {
          // Not an XM6; keep original reply.
        }
      }

      if (resp.length >= 7 && resp[2] === 0x01) {
        const on = resp[3] !== 0;
        const ambient = resp[4] !== 0;
        const voice = resp[5] !== 0;
        const level = resp[6];
        if (this._isAmbientFulfilled()) {
          this._ambientSoundControl.current = this._ambientSoundControl.desired = on;
          this._asmLevel.current = this._asmLevel.desired = ambient ? level : 0;
          this._focusOnVoice.current = this._focusOnVoice.desired = voice;
        }
      }
      return;
    }

    const resp = await this._conn.sendCommandAndReadResponse(
      [V1Command.AMBIENT_GET, 0x02],
      V1Command.AMBIENT_RET,
      0x02
    );
    if (resp.length === 8) {
      const enabled = resp[2] !== 0;
      const settingType = resp[3];
      const settingValue = resp[4];
      const level = resp[7];
      const ambient = enabled && settingValue === 0x00 && level > 0;
      const voice = resp[6] !== 0;

      if (settingType <= NC_ASM_SETTING_TYPE.DUAL_SINGLE_OFF) {
        this._ncAsmSettingType = settingType;
      }
      if (resp[5] <= ASM_SETTING_TYPE.LEVEL_ADJUSTMENT) {
        this._asmSettingType = resp[5];
      }
      if (this._isAmbientFulfilled()) {
        this._ambientSoundControl.current = this._ambientSoundControl.desired = enabled;
        this._asmLevel.current = this._asmLevel.desired = ambient ? level : 0;
        this._focusOnVoice.current = this._focusOnVoice.desired = ambient && voice;
      }
    }
  }

  async probeCapabilities() {
    if (this._conn.getProtocolVersion() === ProtocolVersion.V1) {
      try {
        const r = await this._conn.sendCommandAndReadResponse(
          [V1Command.FW_GET, 0x02],
          V1Command.FW_RET,
          0x02
        );
        if (r.length > 3) {
          this._firmware = decodeAscii(r.slice(3));
          this._hasFirmware = true;
        }
      } catch {}

      try {
        const r = await this._conn.sendCommandAndReadResponse(
          [V1Command.CODEC_GET, 0x00],
          V1Command.CODEC_RET,
          0x00
        );
        if (r.length >= 3) {
          const n = codecName(r[2]);
          if (n) {
            this._codec = n;
            this._hasCodec = true;
          }
        }
      } catch {}

      try {
        const r = await this._conn.sendCommandAndReadResponse(
          [V1Command.BTNMODE_GET, V1Command.SUB_AUTO_POWER_OFF],
          V1Command.BTNMODE_RET,
          V1Command.SUB_AUTO_POWER_OFF
        );
        if (r.length >= 5) {
          this._autoPowerOff = apoIndexFromCode(r[3], r[4]);
          this._hasAutoPowerOff = true;
        }
      } catch {}

      try {
        const r = await this._conn.sendCommandAndReadResponse(
          [V1Command.BTNMODE_GET, V1Command.SUB_SPEAK_TO_CHAT],
          V1Command.BTNMODE_RET,
          V1Command.SUB_SPEAK_TO_CHAT
        );
        if (r.length >= 4 && r[2] === 0x01) {
          this._speakToChat = r[3] !== 0;
          this._hasSpeakToChat = true;
        }
      } catch {}
      return;
    }

    try {
      const r = await this._conn.sendCommandAndReadResponse(
        [V2Command.FW_GET, 0x02],
        V2Command.FW_RET
      );
      if (r.length > 3) {
        this._firmware = decodeAscii(r.slice(3));
        this._hasFirmware = true;
      }
    } catch {}

    try {
      const r = await this._conn.sendCommandAndReadResponse(
        [V2Command.CODEC_GET, 0x02],
        V2Command.CODEC_RET
      );
      if (r.length >= 3) {
        const n = codecName(r[2]);
        if (n) {
          this._codec = n;
          this._hasCodec = true;
        }
      }
    } catch {}

    try {
      const r = await this._conn.sendCommandAndReadResponse(
        [V2Command.APO_GET, 0x05],
        V2Command.APO_RET
      );
      if (r.length >= 4) {
        this._autoPowerOff = apoIndexFromCode(r[2], r[3]);
        this._hasAutoPowerOff = true;
      }
    } catch {}

    try {
      const r = await this._conn.sendCommandAndReadResponse(
        [V2Command.BTNMODE_GET, V2Command.SUB_ADAPTIVE_VOLUME],
        V2Command.BTNMODE_RET,
        V2Command.SUB_ADAPTIVE_VOLUME
      );
      if (r.length >= 3) {
        this._adaptiveVolume = r[2] === 0;
        this._hasAdaptiveVolume = true;
      }
    } catch {}

    try {
      const r = await this._conn.sendCommandAndReadResponse(
        [V2Command.BTNMODE_GET, V2Command.SUB_SPEAK_TO_CHAT],
        V2Command.BTNMODE_RET,
        V2Command.SUB_SPEAK_TO_CHAT
      );
      if (r.length >= 3) {
        this._speakToChat = r[2] === 0;
        this._hasSpeakToChat = true;
      }
    } catch {}
  }

  async setAutoPowerOff(index) {
    if (index < 0 || index > 5) throw new Error('Invalid auto power-off option');
    if (!this._hasAutoPowerOff) throw new Error('Auto power-off capability has not been confirmed');
    const [c0, c1] = APO_CODES[index];
    if (this._conn.getProtocolVersion() === ProtocolVersion.V1) {
      await this._conn.sendCommand([
        V1Command.BTNMODE_SET,
        V1Command.SUB_AUTO_POWER_OFF,
        0x01,
        c0,
        c1,
      ]);
    } else {
      await this._conn.sendCommand([V2Command.APO_SET, 0x05, c0, c1]);
    }
    this._autoPowerOff = index;
  }

  async setSpeakToChat(enabled) {
    if (!this._hasSpeakToChat) throw new Error('Speak-to-Chat capability has not been confirmed');
    if (this._conn.getProtocolVersion() === ProtocolVersion.V1) {
      await this._conn.sendCommand([
        V1Command.BTNMODE_SET,
        V1Command.SUB_SPEAK_TO_CHAT,
        0x01,
        enabled ? 0x01 : 0x00,
      ]);
    } else {
      await this._conn.sendCommand([
        V2Command.BTNMODE_SET,
        V2Command.SUB_SPEAK_TO_CHAT,
        enabled ? 0x00 : 0x01,
        0x01,
      ]);
    }
    this._speakToChat = Boolean(enabled);
  }

  async setAdaptiveVolume(enabled) {
    if (this._conn.getProtocolVersion() !== ProtocolVersion.V2 || !this._hasAdaptiveVolume) {
      throw new Error('Adaptive volume capability has not been confirmed');
    }
    await this._conn.sendCommand([
      V2Command.BTNMODE_SET,
      V2Command.SUB_ADAPTIVE_VOLUME,
      enabled ? 0x00 : 0x01,
    ]);
    this._adaptiveVolume = Boolean(enabled);
  }

  async requestMultipoint() {
    if (this._conn.getProtocolVersion() !== ProtocolVersion.V2) return;

    let log = '';
    let targetIsDiscovery = true;
    const read = async (cmd, retCommandId, retSubType, dataType) => {
      const label = dataType === DATA_TYPE.DATA_MDR_NO2 ? 'T2 ' : 'T1 ';
      try {
        const resp = await this._conn.sendCommandAndReadResponse(
          cmd,
          retCommandId,
          retSubType,
          dataType
        );
        const line = `${label}${hexString(cmd)} -> ${hexString(resp)}\n`;
        if (targetIsDiscovery) this._multipointDiscoveryLog += line;
        else log += line;
        return resp;
      } catch (err) {
        const line = `${label}${hexString(cmd)} -> (${err?.message || err})\n`;
        if (targetIsDiscovery) this._multipointDiscoveryLog += line;
        else log += line;
        return new Uint8Array(0);
      }
    };

    let hasPairedDevices = false;
    let pairedDevices = [];
    let hasPinState = false;
    let pinned = false;

    if (!this._table2Supported) {
      log += 'table 2 not advertised in the init reply; skipped the device list\n';
    } else {
      if (!this._table2FunctionsRead) {
        targetIsDiscovery = true;
        const resp = await read(
          [V2Table2Command.SUPPORT_FUNCTION_GET, 0x00],
          V2Table2Command.SUPPORT_FUNCTION_RET,
          0x00,
          DATA_TYPE.DATA_MDR_NO2
        );
        if (resp.length >= 3) {
          const count = resp[2];
          const functions = [];
          for (let i = 0; i < count && 3 + i * 2 < resp.length; i++) {
            functions.push(resp[3 + i * 2]);
          }
          this._table2Functions = functions;
          this._table2FunctionsRead = true;
        }
      }

      targetIsDiscovery = false;
      const supports = (fn) => this._table2Functions.includes(fn);
      const withCod =
        supports(V2Table2Command.FN_DEVICES_WITH_COD) ||
        supports(V2Table2Command.FN_DEVICES_WITH_COD_LE);

      if (withCod || supports(V2Table2Command.FN_DEVICES_CLASSIC)) {
        const type = withCod
          ? V2Table2Command.PERI_DEVICES_WITH_COD
          : V2Table2Command.PERI_DEVICES_CLASSIC;
        const resp = await read(
          [V2Table2Command.PERI_GET_PARAM, type],
          V2Table2Command.PERI_RET_PARAM,
          type,
          DATA_TYPE.DATA_MDR_NO2
        );
        const parsed = parsePairedDevices(resp, withCod);
        if (parsed) {
          hasPairedDevices = true;
          pairedDevices = parsed;
        } else if (resp.length > 0) {
          log += 'device list: unexpected layout\n';
        }
      }

      if (supports(V2Table2Command.FN_SOURCE_SWITCH)) {
        const resp = await read(
          [V2Table2Command.PERI_GET_PARAM, V2Table2Command.PERI_SOURCE_SWITCH],
          V2Table2Command.PERI_RET_PARAM,
          V2Table2Command.PERI_SOURCE_SWITCH,
          DATA_TYPE.DATA_MDR_NO2
        );
        if (resp.length >= 3) {
          hasPinState = true;
          pinned = resp[2] === 0x00;
        }
      }
    }

    if (!this._multipointSlotSearched) {
      targetIsDiscovery = true;
      for (let candidate = V2Command.GS_SLOT_FIRST; candidate <= V2Command.GS_SLOT_LAST; candidate++) {
        const resp = await read(
          [V2Command.GS_GET_CAPABILITY, candidate, V2Command.GS_DISPLAY_LANGUAGE_ENGLISH],
          V2Command.GS_RET_CAPABILITY,
          candidate,
          DATA_TYPE.DATA_MDR
        );
        if (resp.length < 5 || resp[2] !== 0x00) continue;
        const nameLength = resp[4];
        if (5 + nameLength > resp.length) continue;
        const name = decodeAscii(resp.slice(5, 5 + nameLength));
        if (name === 'MULTIPOINT_SETTING') {
          this._multipointSlot = candidate;
          break;
        }
      }
      this._multipointSlotSearched = true;
    }

    targetIsDiscovery = false;
    let hasMultipointSetting = false;
    let multipointEnabled = false;
    if (this._multipointSlot > 0) {
      const resp = await read(
        [V2Command.GS_GET_PARAM, this._multipointSlot],
        V2Command.GS_RET_PARAM,
        this._multipointSlot,
        DATA_TYPE.DATA_MDR
      );
      if (resp.length >= 4 && resp[2] === 0x00) {
        hasMultipointSetting = true;
        multipointEnabled = resp[3] === 0x00;
      }
    }

    this._hasPairedDevices = hasPairedDevices;
    this._pairedDevices = pairedDevices;
    this._hasPlaybackPinState = hasPinState;
    this._playbackPinned = pinned;
    this._hasMultipointSetting = hasMultipointSetting;
    this._multipointEnabled = multipointEnabled;
    this._multipointDiagnostics =
      `init ${this._initReply.length ? hexString(this._initReply) : '(no reply)'}\n` +
      this._multipointDiscoveryLog +
      this._multipointWriteLog +
      log;
  }

  async switchPlaybackDevice(address) {
    const supported =
      this._table2Supported &&
      this._table2Functions.includes(V2Table2Command.FN_SOURCE_SWITCH);
    if (!supported) {
      throw new RecoverableError("This headset doesn't support switching the playback device.");
    }
    const match = this._pairedDevices.find(
      (d) => d.slot !== 0 && d.address.toUpperCase() === address.toUpperCase()
    );
    if (!match || match.address.length !== V2Table2Command.BT_ADDRESS_LENGTH) {
      throw new RecoverableError("That device isn't connected to the headset.");
    }

    const addrBytes = Array.from(match.address, (ch) => ch.charCodeAt(0) & 0xff);
    const cmd = [
      V2Table2Command.PERI_SET_EXTENDED_PARAM,
      V2Table2Command.PERI_SOURCE_SWITCH,
      ...addrBytes,
    ];
    let result = V2Table2Command.RESULT_NO_CONFIRMATION;
    let line = `W T2 ${hexString(cmd)} -> `;
    try {
      const resp = await this._conn.sendCommandAndReadResponse(
        cmd,
        V2Table2Command.PERI_NTFY_EXTENDED_PARAM,
        V2Table2Command.PERI_SOURCE_SWITCH,
        DATA_TYPE.DATA_MDR_NO2
      );
      line += hexString(resp);
      if (resp.length >= 3) result = resp[2];
    } catch (err) {
      line += `(${err?.message || err})`;
    }
    this._multipointWriteLog += `${line}\n`;
    return result;
  }

  async setPlaybackPinned(pinned) {
    if (!this._hasPlaybackPinState) {
      throw new RecoverableError("This headset doesn't support fixing the playback device.");
    }
    const value = pinned ? 0x00 : 0x01;
    const cmd = [V2Table2Command.PERI_SET_PARAM, V2Table2Command.PERI_SOURCE_SWITCH, value];
    let result = V2Table2Command.RESULT_NO_CONFIRMATION;
    let line = `W T2 ${hexString(cmd)} -> `;
    try {
      const resp = await this._conn.sendCommandAndReadResponse(
        cmd,
        V2Table2Command.PERI_NTFY_PARAM,
        V2Table2Command.PERI_SOURCE_SWITCH,
        DATA_TYPE.DATA_MDR_NO2
      );
      line += hexString(resp);
      if (resp.length >= 4) result = resp[3];
      else if (resp.length === 3) {
        result =
          resp[2] === value ? V2Table2Command.RESULT_SUCCESS : V2Table2Command.RESULT_FAIL;
      }
    } catch (err) {
      line += `(${err?.message || err})`;
    }
    this._multipointWriteLog += `${line}\n`;
    return result;
  }

  async setMultipoint(enabled) {
    if (!this._hasMultipointSetting) {
      throw new RecoverableError("This headset doesn't report a multipoint setting.");
    }
    await this._conn.sendCommand([
      V2Command.GS_SET_PARAM,
      this._multipointSlot,
      0x00,
      enabled ? 0x00 : 0x01,
    ]);
    await this._conn.sendCommand([
      V2Command.SYSCTL_SET,
      0x00,
      V2Command.SUB_SYSCTL_MULTIPOINT,
      0x01,
    ]);
    this._multipointEnabled = Boolean(enabled);
  }

  setAmbientSoundControl(val) {
    this._ambientSoundControl.desired = Boolean(val);
  }

  setFocusOnVoice(val) {
    this._focusOnVoice.desired = Boolean(val);
  }

  setAsmLevel(val) {
    this._asmLevel.desired = clamp(val, 0, 20);
  }

  setSurroundPosition(val) {
    this._surroundPosition.desired = val;
  }

  setVptType(val) {
    this._vptType.desired = val;
  }

  isFocusOnVoiceAvailable() {
    return (
      this._ambientSoundControl.current &&
      this._asmLevel.current > MINIMUM_VOICE_FOCUS_STEP
    );
  }

  discardAmbientChanges() {
    this._ambientSoundControl.desired = this._ambientSoundControl.current;
    this._asmLevel.desired = this._asmLevel.current;
    this._focusOnVoice.desired = this._focusOnVoice.current;
  }

  _isAmbientFulfilled() {
    return (
      this._ambientSoundControl.current === this._ambientSoundControl.desired &&
      this._asmLevel.current === this._asmLevel.desired &&
      this._focusOnVoice.current === this._focusOnVoice.desired
    );
  }

  isChanged() {
    const ambientChanged = !this._isAmbientFulfilled();
    const vptChanged =
      this._conn.getProtocolVersion() === ProtocolVersion.V1 &&
      (this._surroundPosition.current !== this._surroundPosition.desired ||
        this._vptType.current !== this._vptType.desired);
    return ambientChanged || vptChanged;
  }

  async setChanges() {
    const version = this._conn.getProtocolVersion();
    const ambientSnapshot = {
      on: this._ambientSoundControl.desired,
      voice: this._focusOnVoice.desired,
      level: this._asmLevel.desired,
    };

    if (!this._isAmbientFulfilled()) {
      if (version === ProtocolVersion.V2) {
        const asmLevel = ambientSnapshot.level > 0 ? ambientSnapshot.level : 1;
        await this._conn.sendCommand(
          serializeNcAndAsmSettingV2(
            ambientSnapshot.on ? NC_ASM_EFFECT.ON : NC_ASM_EFFECT.OFF,
            ambientSnapshot.level > 0
              ? NC_ASM_SETTING_TYPE_V2.AMBIENT_SOUND
              : NC_ASM_SETTING_TYPE_V2.NOISE_CANCELLING,
            ambientSnapshot.voice ? ASM_ID.VOICE : ASM_ID.NORMAL,
            asmLevel
          )
        );
      } else {
        const ncAsmEffect = ambientSnapshot.on
          ? NC_ASM_EFFECT.ADJUSTMENT_COMPLETION
          : NC_ASM_EFFECT.OFF;
        const asmId = ambientSnapshot.voice ? ASM_ID.VOICE : ASM_ID.NORMAL;
        const asmLevel = ambientSnapshot.on ? ambientSnapshot.level : 0;
        const noiseCancelling = ambientSnapshot.on && ambientSnapshot.level === 0;
        const ncValue = noiseCancelling
          ? this._ncAsmSettingType === NC_ASM_SETTING_TYPE.DUAL_SINGLE_OFF
            ? NC_DUAL_SINGLE_VALUE.DUAL
            : NC_DUAL_SINGLE_VALUE.SINGLE
          : NC_DUAL_SINGLE_VALUE.OFF;

        await this._conn.sendCommand(
          serializeNcAndAsmSetting(
            ncAsmEffect,
            this._ncAsmSettingType,
            ncValue,
            this._asmSettingType,
            asmId,
            asmLevel
          )
        );
      }

      if (this._ambientSoundControl.desired === ambientSnapshot.on) {
        this._ambientSoundControl.current = ambientSnapshot.on;
      }
      if (this._asmLevel.desired === ambientSnapshot.level) {
        this._asmLevel.current = ambientSnapshot.level;
      }
      if (this._focusOnVoice.desired === ambientSnapshot.voice) {
        this._focusOnVoice.current = ambientSnapshot.voice;
      }
    }

    if (
      version === ProtocolVersion.V1 &&
      (this._vptType.current !== this._vptType.desired ||
        this._surroundPosition.current !== this._surroundPosition.desired)
    ) {
      let command;
      let preset;
      const vptDesired = this._vptType.desired;
      const posDesired = this._surroundPosition.desired;

      if (vptDesired !== 0) {
        command = VPT_INQUIRED_TYPE.VPT;
        preset = vptDesired;
      } else if (posDesired !== SOUND_POSITION_PRESET.OFF) {
        command = VPT_INQUIRED_TYPE.SOUND_POSITION;
        preset = posDesired;
      } else if (this._surroundPosition.current !== SOUND_POSITION_PRESET.OFF) {
        command = VPT_INQUIRED_TYPE.SOUND_POSITION;
        preset = SOUND_POSITION_PRESET.OFF;
      } else {
        command = VPT_INQUIRED_TYPE.VPT;
        preset = 0;
      }

      await this._conn.sendCommand(serializeVptSetting(command, preset));
      if (this._vptType.desired === vptDesired) this._vptType.current = vptDesired;
      if (this._surroundPosition.desired === posDesired) {
        this._surroundPosition.current = posDesired;
      }
    }
  }

  getState() {
    return {
      protocolVersion: this._conn.getProtocolVersion(),
      deviceName: this._deviceName,
      isTenBandEq: this.isTenBandEqualizer(),
      ambient: {
        on: this._ambientSoundControl.current,
        level: this._asmLevel.current,
        focusOnVoice: this._focusOnVoice.current,
        focusOnVoiceAvailable: this.isFocusOnVoiceAvailable(),
        mode: !this._ambientSoundControl.current
          ? 'off'
          : this._asmLevel.current > 0
            ? 'ambient'
            : 'nc',
      },
      battery: {
        hasBattery: this._hasBattery,
        level: this._batteryLevel,
        charging: this._batteryCharging,
        hasDual: this._hasDualBattery,
        left: this._batteryLeft,
        right: this._batteryRight,
        caseLevel: this._batteryCase,
        leftCharging: this._batteryLeftCharging,
        rightCharging: this._batteryRightCharging,
        caseCharging: this._batteryCaseCharging,
      },
      eq: {
        hasEqualizer: this._hasEqualizer,
        preset: this._eqPreset,
        clearBass: this._eqClearBass,
        bands: [...this._eqBands],
        tenBand: this.isTenBandEqualizer(),
      },
      dsee: {
        hasDsee: this._hasDsee,
        enabled: this._dsee,
      },
      features: {
        hasFirmware: this._hasFirmware,
        firmware: this._firmware,
        hasCodec: this._hasCodec,
        codec: this._codec,
        hasAutoPowerOff: this._hasAutoPowerOff,
        autoPowerOff: this._autoPowerOff,
        hasSpeakToChat: this._hasSpeakToChat,
        speakToChat: this._speakToChat,
        hasAdaptiveVolume: this._hasAdaptiveVolume,
        adaptiveVolume: this._adaptiveVolume,
      },
      multipoint: {
        supported: this._table2Supported,
        hasPairedDevices: this._hasPairedDevices,
        pairedDevices: this._pairedDevices.map((d) => ({ ...d })),
        hasPlaybackPinState: this._hasPlaybackPinState,
        playbackPinned: this._playbackPinned,
        hasMultipointSetting: this._hasMultipointSetting,
        multipointEnabled: this._multipointEnabled,
        diagnostics: this._multipointDiagnostics,
      },
      vpt: {
        vptType: this._vptType.current,
        surroundPosition: this._surroundPosition.current,
      },
    };
  }
}
