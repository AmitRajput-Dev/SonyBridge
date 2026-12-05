import {
  DATA_TYPE,
  END_MARKER,
  MAX_BLUETOOTH_MESSAGE_SIZE,
  ProtocolVersion,
  RecoverableError,
  SERVICE_UUID_V1,
  SERVICE_UUID_V2,
  START_MARKER,
} from './constants.js';
import { packageDataForBt, unpackBtMessage } from './serializer.js';

function normalizeUuid(uuid) {
  return typeof uuid === 'string' ? uuid.trim().toLowerCase() : '';
}

export function protocolVersionFromPort(port) {
  if (!port || typeof port.getInfo !== 'function') return null;
  const info = port.getInfo() || {};
  const id = normalizeUuid(info.bluetoothServiceClassId);
  if (id === SERVICE_UUID_V2) return ProtocolVersion.V2;
  if (id === SERVICE_UUID_V1) return ProtocolVersion.V1;
  return null;
}

export function isSonyBridgePort(port) {
  return protocolVersionFromPort(port) !== null;
}

/**
 * Web Serial Bluetooth Classic RFCOMM transport for Sony headphones.
 * No native binary, no admin permission, and no Native Messaging host required.
 */
export class WebSerialTransport {
  constructor() {
    this._port = null;
    this._protocolVersion = ProtocolVersion.V2;
    this._connected = false;
    this._reader = null;
    this._writer = null;
    this._writeChain = Promise.resolve();
    this._readLoopPromise = null;
    this._closing = false;

    this._messageQueue = [];
    this._waiters = [];

    this.onDisconnect = null;
    this.onMessage = null;
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  static async requestSonyPort() {
    if (!WebSerialTransport.isSupported()) {
      throw new Error('Web Serial API is not available in this browser context.');
    }
    return navigator.serial.requestPort({
      filters: [
        { bluetoothServiceClassId: SERVICE_UUID_V1 },
        { bluetoothServiceClassId: SERVICE_UUID_V2 },
      ],
      allowedBluetoothServiceClassIds: [SERVICE_UUID_V1, SERVICE_UUID_V2],
    });
  }

  static async getGrantedSonyPorts() {
    if (!WebSerialTransport.isSupported()) return [];
    const ports = await navigator.serial.getPorts();
    return ports.filter(isSonyBridgePort);
  }

  get port() {
    return this._port;
  }

  isConnected() {
    return this._connected && this._port !== null;
  }

  getProtocolVersion() {
    return this._protocolVersion;
  }

  setProtocolVersion(version) {
    this._protocolVersion = version;
  }

  async connect(port, { baudRate = 9600, protocolVersionOverride = null } = {}) {
    if (!port) throw new Error('No serial port provided.');
    await this.disconnect();

    this._closing = false;
    this._port = port;
    this._protocolVersion =
      protocolVersionOverride || protocolVersionFromPort(port) || ProtocolVersion.V2;

    try {
      await port.open({ baudRate });
    } catch (err) {
      // If a previous session left the port open in the same context, try reusing or re-throw.
      if (!(err && err.name === 'InvalidStateError' && port.readable && port.writable)) {
        this._port = null;
        throw new RecoverableError(`Couldn't open Bluetooth RFCOMM port: ${err?.message || err}`, true);
      }
    }

    if (!port.readable || !port.writable) {
      await this.disconnect();
      throw new RecoverableError('Bluetooth port opened without readable/writable streams.', true);
    }

    this._connected = true;
    this._onPortDisconnectBound = () => {
      this._handleUnexpectedClose('The headphones disconnected.');
    };
    port.addEventListener?.('disconnect', this._onPortDisconnectBound);

    this._startReadLoop();
  }

  async sendBytes(bytes) {
    if (!this.isConnected() || !this._port?.writable) {
      throw new RecoverableError('Not connected', true);
    }
    const payload = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);

    // Serialize writes so ACKs and command frames never interleave mid-packet.
    const writeOp = this._writeChain.then(async () => {
      if (!this.isConnected() || !this._port?.writable) {
        throw new RecoverableError('Not connected', true);
      }
      const writer = this._port.writable.getWriter();
      this._writer = writer;
      try {
        await writer.write(payload);
      } finally {
        this._writer = null;
        writer.releaseLock();
      }
    });

    this._writeChain = writeOp.catch(() => {});
    await writeOp;
    return payload.length;
  }

  /**
   * Waits for the next decoded protocol message without cancelling the underlying ReadableStream on timeout.
   */
  waitForMessage(timeoutMs = 2500) {
    if (this._messageQueue.length > 0) {
      return Promise.resolve(this._messageQueue.shift());
    }
    if (!this.isConnected()) {
      return Promise.reject(new RecoverableError('Not connected', true));
    }

    return new Promise((resolve, reject) => {
      const waiter = { resolve: null, reject: null, timer: null };
      const cleanup = () => {
        if (waiter.timer !== null) {
          clearTimeout(waiter.timer);
          waiter.timer = null;
        }
        const idx = this._waiters.indexOf(waiter);
        if (idx !== -1) this._waiters.splice(idx, 1);
      };

      waiter.resolve = (msg) => {
        cleanup();
        resolve(msg);
      };
      waiter.reject = (err) => {
        cleanup();
        reject(err);
      };
      waiter.timer = setTimeout(() => {
        cleanup();
        reject(new RecoverableError('recv timed out', false));
      }, timeoutMs);

      this._waiters.push(waiter);
    });
  }

  async disconnect() {
    this._closing = true;
    const port = this._port;
    this._connected = false;
    this._port = null;

    if (port && this._onPortDisconnectBound) {
      port.removeEventListener?.('disconnect', this._onPortDisconnectBound);
      this._onPortDisconnectBound = null;
    }

    this._rejectAllWaiters(new RecoverableError('Disconnected', true));
    this._messageQueue.length = 0;

    if (this._reader) {
      try {
        await this._reader.cancel();
      } catch {
        // Ignore stream cancel errors during teardown.
      }
    }

    if (this._readLoopPromise) {
      try {
        await this._readLoopPromise;
      } catch {
        // Ignore loop errors during teardown.
      }
      this._readLoopPromise = null;
    }

    if (this._writer) {
      try {
        this._writer.releaseLock();
      } catch {
        // Ignore.
      }
      this._writer = null;
    }

    if (port) {
      try {
        await port.close();
      } catch {
        // Ignore already-closed ports.
      }
    }
  }

  _rejectAllWaiters(err) {
    while (this._waiters.length > 0) {
      const waiter = this._waiters.shift();
      waiter.reject(err);
    }
  }

  _handleUnexpectedClose(reason) {
    if (this._closing || !this._connected) return;
    this._connected = false;
    this._rejectAllWaiters(new RecoverableError(reason, true));
    this.disconnect().finally(() => {
      this.onDisconnect?.(reason);
    });
  }

  _dispatchMessage(msg) {
    if (this.onMessage) {
      try {
        this.onMessage(msg);
      } catch {
        // UI listeners must not break the reader loop.
      }
    }
    if (this._waiters.length > 0) {
      const waiter = this._waiters.shift();
      waiter.resolve(msg);
    } else {
      this._messageQueue.push(msg);
      // Bound unconsumed unsolicited messages so idle sessions cannot leak memory.
      if (this._messageQueue.length > 64) {
        this._messageQueue.shift();
      }
    }
  }

  _startReadLoop() {
    const port = this._port;
    const reader = port.readable.getReader();
    this._reader = reader;

    let ongoingMessage = false;
    let msgBytes = [];

    this._readLoopPromise = (async () => {
      try {
        while (!this._closing && this._port === port) {
          const { value, done } = await reader.read();
          if (done) {
            if (!this._closing) {
              this._handleUnexpectedClose('The headphones closed the connection.');
            }
            break;
          }
          if (!value || value.length === 0) continue;

          for (let i = 0; i < value.length; i++) {
            const byte = value[i];
            if (byte === START_MARKER) {
              // Resync on START_MARKER: discard any truncated partial frame.
              msgBytes = [];
              ongoingMessage = true;
            } else if (ongoingMessage && byte === END_MARKER) {
              ongoingMessage = false;
              const rawFrame = new Uint8Array(msgBytes);
              msgBytes = [];
              try {
                const msg = unpackBtMessage(rawFrame);
                // Immediately ACK DATA_MDR / DATA_MDR_NO2 frames so the headset does not retransmit.
                if (msg.dataType === DATA_TYPE.DATA_MDR || msg.dataType === DATA_TYPE.DATA_MDR_NO2) {
                  const ack = packageDataForBt(
                    new Uint8Array(0),
                    DATA_TYPE.ACK,
                    (1 - msg.seqNumber) & 0xff
                  );
                  await this.sendBytes(ack);
                }
                this._dispatchMessage(msg);
              } catch {
                // Corrupt or truncated frame; next START_MARKER resyncs cleanly.
              }
            } else if (ongoingMessage) {
              msgBytes.push(byte);
              if (msgBytes.length > MAX_BLUETOOTH_MESSAGE_SIZE) {
                ongoingMessage = false;
                msgBytes = [];
              }
            }
          }
        }
      } catch (err) {
        if (!this._closing) {
          this._handleUnexpectedClose(`Bluetooth read error: ${err?.message || err}`);
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // Ignore.
        }
        if (this._reader === reader) {
          this._reader = null;
        }
      }
    })();
  }
}
