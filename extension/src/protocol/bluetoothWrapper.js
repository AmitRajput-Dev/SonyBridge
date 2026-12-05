import { DATA_TYPE, RecoverableError } from './constants.js';
import { packageDataForBt } from './serializer.js';

const MAX_FRAMES_PER_TRANSACTION = 16;

/**
 * Serializes Sony MDR transactions over a transport (WebSerialTransport or mock transport in tests).
 * Mirrors Client/BluetoothWrapper.cpp.
 */
export class BluetoothWrapper {
  constructor(transport) {
    this._transport = transport;
    this._seqNumber = 0;
    this._queue = Promise.resolve();
    this.onUnsolicitedMessage = null;
  }

  isConnected() {
    return this._transport.isConnected();
  }

  getProtocolVersion() {
    return this._transport.getProtocolVersion();
  }

  setProtocolVersion(version) {
    if (typeof this._transport.setProtocolVersion === 'function') {
      this._transport.setProtocolVersion(version);
    }
  }

  async connect(target, options) {
    return this._enqueue(async () => {
      this._seqNumber = 0;
      await this._transport.connect(target, options);
    });
  }

  async disconnect() {
    this._seqNumber = 0;
    await this._transport.disconnect();
  }

  sendCommand(bytes, dataType = DATA_TYPE.DATA_MDR, timeoutMs = 2500) {
    return this._enqueue(async () => {
      const frame = packageDataForBt(bytes, dataType, this._seqNumber);
      this._seqNumber = (this._seqNumber + 1) & 0xff;
      const bytesSent = await this._transport.sendBytes(frame);
      await this._waitForAck(timeoutMs);
      return bytesSent;
    });
  }

  sendCommandAndReadResponse(
    bytes,
    retCommandId,
    retSubType = -1,
    dataType = DATA_TYPE.DATA_MDR,
    timeoutMs = 2500
  ) {
    return this._enqueue(async () => {
      const frame = packageDataForBt(bytes, dataType, this._seqNumber);
      this._seqNumber = (this._seqNumber + 1) & 0xff;
      await this._transport.sendBytes(frame);

      for (let i = 0; i < MAX_FRAMES_PER_TRANSACTION; i++) {
        const msg = await this._transport.waitForMessage(timeoutMs);
        if (msg.dataType === DATA_TYPE.ACK) {
          this._seqNumber = msg.seqNumber;
          continue;
        }
        if (
          msg.dataType === dataType &&
          msg.payload.length > 0 &&
          msg.payload[0] === (retCommandId & 0xff) &&
          (retSubType < 0 ||
            (msg.payload.length >= 2 && msg.payload[1] === (retSubType & 0xff)))
        ) {
          return msg.payload;
        }
        this.onUnsolicitedMessage?.(msg);
      }

      throw new RecoverableError('No matching response received from device', true);
    });
  }

  async _waitForAck(timeoutMs) {
    for (let i = 0; i < MAX_FRAMES_PER_TRANSACTION; i++) {
      const msg = await this._transport.waitForMessage(timeoutMs);
      if (msg.dataType === DATA_TYPE.ACK) {
        this._seqNumber = msg.seqNumber;
        return;
      }
      this.onUnsolicitedMessage?.(msg);
    }
    throw new RecoverableError('No acknowledgment received from device', true);
  }

  _enqueue(task) {
    const run = this._queue.then(task);
    this._queue = run.catch(() => {});
    return run;
  }
}
