import test from 'node:test';
import assert from 'node:assert/strict';

import { DATA_TYPE, ProtocolVersion, SERVICE_UUID_V2 } from '../src/protocol/constants.js';
import { packageDataForBt, unpackBtMessage } from '../src/protocol/serializer.js';
import { WebSerialTransport } from '../src/protocol/webSerialTransport.js';

function createFakeSerialPort(chunks, { uuid = SERVICE_UUID_V2 } = {}) {
  const written = [];
  let controllerRef;

  const readable = new ReadableStream({
    start(controller) {
      controllerRef = controller;
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
    },
  });

  const writable = new WritableStream({
    write(chunk) {
      written.push(new Uint8Array(chunk));
    },
  });

  return {
    written,
    closeStream() {
      controllerRef?.close();
    },
    getInfo() {
      return { bluetoothServiceClassId: uuid };
    },
    async open() {},
    async close() {},
    addEventListener() {},
    removeEventListener() {},
    readable,
    writable,
  };
}

test('WebSerialTransport resyncs across split chunks, handles back-to-back frames, and ACKs DATA_MDR', async () => {
  const f1 = packageDataForBt([0x01, 0x00, 0, 0, 0, 2, 0, 0], DATA_TYPE.DATA_MDR, 0);
  const f2 = packageDataForBt([0x23, 0x00, 75, 0], DATA_TYPE.DATA_MDR, 1);

  // Prefix with truncated garbage, then split f1 + f2 across arbitrary chunk boundaries.
  const combined = new Uint8Array([0x3e, 0x0c, 0x99, ...f1, ...f2]);
  const chunks = [
    combined.slice(0, 7),
    combined.slice(7, 15),
    combined.slice(15),
  ];

  const fakePort = createFakeSerialPort(chunks);
  const transport = new WebSerialTransport();
  await transport.connect(fakePort);

  assert.equal(transport.getProtocolVersion(), ProtocolVersion.V2);

  const m1 = await transport.waitForMessage(1000);
  const m2 = await transport.waitForMessage(1000);

  assert.equal(m1.dataType, DATA_TYPE.DATA_MDR);
  assert.equal(m1.seqNumber, 0);
  assert.deepEqual(m1.payload, new Uint8Array([0x01, 0x00, 0, 0, 0, 2, 0, 0]));

  assert.equal(m2.dataType, DATA_TYPE.DATA_MDR);
  assert.equal(m2.seqNumber, 1);
  assert.deepEqual(m2.payload, new Uint8Array([0x23, 0x00, 75, 0]));

  // Verify host sent toggled ACKs (seq 1 for frame seq 0, seq 0 for frame seq 1).
  assert.equal(fakePort.written.length, 2);
  const ack1 = unpackBtMessage(fakePort.written[0].slice(1, -1));
  const ack2 = unpackBtMessage(fakePort.written[1].slice(1, -1));
  assert.equal(ack1.dataType, DATA_TYPE.ACK);
  assert.equal(ack1.seqNumber, 1);
  assert.equal(ack2.dataType, DATA_TYPE.ACK);
  assert.equal(ack2.seqNumber, 0);

  fakePort.closeStream();
  await transport.disconnect();
});
