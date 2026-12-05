import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  packageDataForBt,
  unpackBtMessage,
  serializeNcAndAsmSetting,
  serializeNcAndAsmSettingV2,
} from '../src/protocol/serializer.js';
import {
  ASM_ID,
  ASM_SETTING_TYPE,
  END_MARKER,
  NC_ASM_EFFECT,
  NC_ASM_SETTING_TYPE,
  NC_ASM_SETTING_TYPE_V2,
  NC_DUAL_SINGLE_VALUE,
  START_MARKER,
} from '../src/protocol/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '../../Client/tests/conformance/fixtures');

function parseHex(text) {
  const trimmed = text.trim();
  if (!trimmed) return new Uint8Array(0);
  return Uint8Array.from(trimmed.split(/\s+/).map((h) => parseInt(h, 16)));
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
}

function loadGoldenFile(filename) {
  const fullPath = path.join(FIXTURES_DIR, filename);
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  const rows = [];
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const [name, typeHex, seqStr, payloadHex, frameHex] = line.split('|');
    rows.push({
      name,
      dataType: parseInt(typeHex, 16),
      sequence: parseInt(seqStr, 10),
      payload: parseHex(payloadHex),
      frame: parseHex(frameHex),
    });
  }
  return rows;
}

for (const goldenFile of ['xm4_v1_frames.golden', 'ult900n_v2_multipoint.golden']) {
  test(`conforms byte-for-byte with ${goldenFile}`, () => {
    const fixtures = loadGoldenFile(goldenFile);
    assert.ok(fixtures.length > 0, `${goldenFile} should have fixtures`);

    for (const f of fixtures) {
      const actual = packageDataForBt(f.payload, f.dataType, f.sequence);
      assert.equal(
        toHex(actual),
        toHex(f.frame),
        `Frame mismatch for ${goldenFile}:${f.name}`
      );
      assert.equal(actual[0], START_MARKER);
      assert.equal(actual[actual.length - 1], END_MARKER);

      const unpacked = unpackBtMessage(actual.slice(1, -1));
      assert.equal(unpacked.dataType, f.dataType);
      assert.equal(unpacked.seqNumber, f.sequence);
      assert.deepEqual(unpacked.payload, f.payload);
    }
  });
}

test('rejects malformed frames matching C++ ProtocolConformanceTests', () => {
  assert.throws(() => unpackBtMessage(new Uint8Array(0)));
  assert.throws(() => unpackBtMessage(new Uint8Array([0x3d])));
  assert.throws(() => unpackBtMessage(new Uint8Array([0x0c, 0, 0, 0, 0, 2, 0, 0])));
  assert.throws(() => unpackBtMessage(new Uint8Array([0x0c, 0, 0, 0, 0, 0, 0x0c, 0])));
  assert.throws(() => unpackBtMessage(new Uint8Array([0x0c, 0, 0, 0, 0, 0, 0x00])));
});

test('serializes V1 and V2 NC/ASM payloads accurately', () => {
  const v1Nc = serializeNcAndAsmSetting(
    NC_ASM_EFFECT.ADJUSTMENT_COMPLETION,
    NC_ASM_SETTING_TYPE.DUAL_SINGLE_OFF,
    NC_DUAL_SINGLE_VALUE.DUAL,
    ASM_SETTING_TYPE.LEVEL_ADJUSTMENT,
    ASM_ID.NORMAL,
    0
  );
  assert.equal(toHex(v1Nc), '68 02 11 02 02 01 00 00');

  const v2Amb = serializeNcAndAsmSettingV2(
    NC_ASM_EFFECT.ON,
    NC_ASM_SETTING_TYPE_V2.AMBIENT_SOUND,
    ASM_ID.VOICE,
    15
  );
  assert.equal(toHex(v2Amb), '68 17 01 01 01 01 0f');
});
