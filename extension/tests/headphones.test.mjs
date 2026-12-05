import test from 'node:test';
import assert from 'node:assert/strict';

import { Headphones, parsePairedDevices } from '../src/headphones.js';
import { BluetoothWrapper } from '../src/protocol/bluetoothWrapper.js';
import {
  DATA_TYPE,
  EQ_PRESET,
  ProtocolVersion,
  V2Command,
  V2Table2Command,
} from '../src/protocol/constants.js';
import { packageDataForBt, unpackBtMessage } from '../src/protocol/serializer.js';

class MockTransport {
  constructor(version, responder) {
    this._version = version;
    this._responder = responder;
    this._connected = false;
    this._queue = [];
    this._waiters = [];
    this.sentFrames = [];
  }

  isConnected() {
    return this._connected;
  }

  getProtocolVersion() {
    return this._version;
  }

  setProtocolVersion(v) {
    this._version = v;
  }

  async connect() {
    this._connected = true;
  }

  async disconnect() {
    this._connected = false;
  }

  async sendBytes(bytes) {
    this.sentFrames.push(bytes);
    const decoded = unpackBtMessage(bytes.slice(1, -1));
    if (decoded.dataType === DATA_TYPE.ACK) return bytes.length;

    const replies = this._responder(decoded, this);
    for (const r of replies) {
      const frame = packageDataForBt(r.payload ?? new Uint8Array(0), r.dataType, r.seqNumber ?? 0);
      const msg = unpackBtMessage(frame.slice(1, -1));
      if (this._waiters.length > 0) {
        this._waiters.shift().resolve(msg);
      } else {
        this._queue.push(msg);
      }
    }
    return bytes.length;
  }

  async waitForMessage() {
    if (this._queue.length > 0) return this._queue.shift();
    return new Promise((resolve) => {
      this._waiters.push({ resolve });
    });
  }
}

test('V2 flow: init, TWS dual+case battery, ambient control, EQ, DSEE, and multipoint', async () => {
  const transport = new MockTransport(ProtocolVersion.V2, (req) => {
    const ack = { dataType: DATA_TYPE.ACK, seqNumber: (1 - req.seqNumber) & 0xff };
    const p = req.payload;

    if (req.dataType === DATA_TYPE.DATA_MDR) {
      if (p[0] === V2Command.INIT_REQUEST) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x01, 0x00, 0, 0, 0, 2, 0x00, 0x00] }];
      }
      if (p[0] === 0x66 && p[1] === 0x17) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x67, 0x17, 0x01, 0x01, 0x01, 0x01, 14] }];
      }
      if (p[0] === V2Command.BATTERY_GET && p[1] === V2Command.BATTERY_SUB_DUAL) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x23, 0x09, 80, 0, 65, 1, 0x64, 0x64] }];
      }
      if (p[0] === V2Command.BATTERY_GET && p[1] === V2Command.BATTERY_SUB_CASE) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x23, 0x0a, 95, 0, 0x1e] }];
      }
      if (p[0] === V2Command.EQ_GET && p[1] === 0x00) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x57, 0x00, EQ_PRESET.MANUAL, 0x06, 13, 8, 9, 10, 11, 12] }];
      }
      if (p[0] === V2Command.DSEE_GET) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0xe7, 0x01, 0x01] }];
      }
      if (p[0] === V2Command.GS_GET_CAPABILITY && p[1] === V2Command.GS_SLOT_FIRST) {
        const name = Array.from('MULTIPOINT_SETTING', (c) => c.charCodeAt(0));
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0xd1, 0xd1, 0x00, 0x00, name.length, ...name, 0] }];
      }
      if (p[0] === V2Command.GS_GET_PARAM && p[1] === 0xd1) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0xd7, 0xd1, 0x00, 0x00] }];
      }
      if (p[0] === 0x68 || p[0] === V2Command.EQ_SET || p[0] === V2Command.DSEE_SET) {
        return [ack];
      }
    }

    if (req.dataType === DATA_TYPE.DATA_MDR_NO2) {
      if (p[0] === V2Table2Command.SUPPORT_FUNCTION_GET) {
        return [
          ack,
          {
            dataType: DATA_TYPE.DATA_MDR_NO2,
            payload: [0x07, 0x00, 2, V2Table2Command.FN_DEVICES_CLASSIC, 1, V2Table2Command.FN_SOURCE_SWITCH, 2],
          },
        ];
      }
      if (p[0] === V2Table2Command.PERI_GET_PARAM && p[1] === V2Table2Command.PERI_DEVICES_CLASSIC) {
        const addr1 = Array.from('AA:BB:CC:DD:EE:01', (c) => c.charCodeAt(0));
        const name1 = Array.from('Work Laptop', (c) => c.charCodeAt(0));
        const addr2 = Array.from('AA:BB:CC:DD:EE:02', (c) => c.charCodeAt(0));
        const name2 = Array.from('Phone', (c) => c.charCodeAt(0));
        return [
          ack,
          {
            dataType: DATA_TYPE.DATA_MDR_NO2,
            payload: [
              0x37,
              0x00,
              2,
              ...addr1,
              1,
              name1.length,
              ...name1,
              ...addr2,
              2,
              name2.length,
              ...name2,
              1,
            ],
          },
        ];
      }
      if (p[0] === V2Table2Command.PERI_GET_PARAM && p[1] === V2Table2Command.PERI_SOURCE_SWITCH) {
        return [ack, { dataType: DATA_TYPE.DATA_MDR_NO2, payload: [0x37, 0x01, 0x00] }];
      }
    }

    return [ack];
  });

  const bt = new BluetoothWrapper(transport);
  await bt.connect({});
  const hp = new Headphones(bt);
  hp.setDeviceName('WF-1000XM5');

  await hp.initDevice();
  await hp.requestAmbientState();
  await hp.requestBattery();
  await hp.requestEqualizer();
  await hp.requestDsee();
  await hp.requestMultipoint();

  const state = hp.getState();
  assert.equal(state.ambient.mode, 'ambient');
  assert.equal(state.ambient.level, 14);
  assert.equal(state.ambient.focusOnVoice, true);

  assert.equal(state.battery.hasDual, true);
  assert.equal(state.battery.left, 80);
  assert.equal(state.battery.right, 65);
  assert.equal(state.battery.rightCharging, true);
  assert.equal(state.battery.caseLevel, 95);

  assert.equal(state.eq.preset, EQ_PRESET.MANUAL);
  assert.equal(state.eq.clearBass, 3);
  assert.deepEqual(state.eq.bands, [-2, -1, 0, 1, 2]);
  assert.equal(state.dsee.enabled, true);

  assert.equal(state.multipoint.multipointEnabled, true);
  assert.equal(state.multipoint.playbackPinned, true);
  assert.equal(state.multipoint.pairedDevices.length, 2);
  assert.equal(state.multipoint.pairedDevices[0].playback, true);
  assert.equal(state.multipoint.pairedDevices[1].playback, false);
});

test('auto-detects WH-1000XM6 via 0x17 zeroed response -> 0x19 NCASM and 10-band EQ', async () => {
  const transport = new MockTransport(ProtocolVersion.V2, (req) => {
    const ack = { dataType: DATA_TYPE.ACK, seqNumber: (1 - req.seqNumber) & 0xff };
    const p = req.payload;
    if (p[0] === 0x66 && p[1] === 0x17) {
      return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x67, 0x17, 0x00, 0x00, 0x00, 0x00, 0x00] }];
    }
    if (p[0] === 0x66 && p[1] === 0x19) {
      return [ack, { dataType: DATA_TYPE.DATA_MDR, payload: [0x67, 0x19, 0x01, 0x01, 0x00, 0x00, 0x01] }];
    }
    if (p[0] === V2Command.EQ_GET && p[1] === V2Command.EQ_TEN_BAND) {
      return [
        ack,
        {
          dataType: DATA_TYPE.DATA_MDR,
          payload: [0x57, 0x04, EQ_PRESET.MANUAL, 10, 6, 7, 8, 6, 5, 4, 6, 7, 8, 9],
        },
      ];
    }
    return [ack];
  });

  const bt = new BluetoothWrapper(transport);
  await bt.connect({});
  const hp = new Headphones(bt);

  await hp.requestAmbientState();
  await hp.requestEqualizer();

  const state = hp.getState();
  assert.equal(state.isTenBandEq, true);
  assert.equal(state.ambient.mode, 'nc');
  assert.deepEqual(state.eq.bands, [6, 7, 8, 6, 5, 4, 6, 7, 8, 9]);
});

test('parsePairedDevices rejects truncated buffers safely', () => {
  assert.equal(parsePairedDevices(new Uint8Array([0x37, 0x00, 1]), false), null);
});
