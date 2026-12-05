import {
  COMMAND_TYPE,
  END_MARKER,
  MAX_AMBIENT_SOUND_LEVEL_V1,
  MAX_BLUETOOTH_MESSAGE_SIZE,
  NC_ASM_INQUIRED_TYPE,
  RecoverableError,
  START_MARKER,
} from './constants.js';

const ESCAPED_BYTE_SENTRY = 61; // 0x3d '='
const ESCAPED_60 = 44;          // 0x2c ','
const ESCAPED_61 = 45;          // 0x2d '-'
const ESCAPED_62 = 46;          // 0x2e '.'

export function escapeSpecials(src) {
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const b = src[i] & 0xff;
    if (b === 60) {
      out.push(ESCAPED_BYTE_SENTRY, ESCAPED_60);
    } else if (b === 61) {
      out.push(ESCAPED_BYTE_SENTRY, ESCAPED_61);
    } else if (b === 62) {
      out.push(ESCAPED_BYTE_SENTRY, ESCAPED_62);
    } else {
      out.push(b);
    }
  }
  return new Uint8Array(out);
}

export function unescapeSpecials(src) {
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const currByte = src[i] & 0xff;
    if (currByte === ESCAPED_BYTE_SENTRY) {
      if (i === src.length - 1) {
        throw new RecoverableError('No data left for escaped byte data', true);
      }
      i += 1;
      const escaped = src[i] & 0xff;
      if (escaped === ESCAPED_60) {
        out.push(60);
      } else if (escaped === ESCAPED_61) {
        out.push(61);
      } else if (escaped === ESCAPED_62) {
        out.push(62);
      } else {
        throw new RecoverableError('Unexpected escaped byte', true);
      }
    } else {
      out.push(currByte);
    }
  }
  return new Uint8Array(out);
}

export function sumChecksum(src, length = src.length) {
  let acc = 0;
  for (let i = 0; i < length; i++) {
    acc = (acc + (src[i] & 0xff)) & 0xff;
  }
  return acc;
}

/**
 * Packages a payload into a Sony MDR Bluetooth frame:
 * <START_MARKER 0x3e> ESCAPE(<dataType> <seq> <4-byte BE size> <payload> <checksum>) <END_MARKER 0x3c>
 */
export function packageDataForBt(payload, dataType, seqNumber) {
  const bytes = payload instanceof Uint8Array ? payload : Uint8Array.from(payload);
  const raw = new Uint8Array(1 + 1 + 4 + bytes.length + 1);
  raw[0] = dataType & 0xff;
  raw[1] = seqNumber & 0xff;
  const len = bytes.length >>> 0;
  raw[2] = (len >>> 24) & 0xff;
  raw[3] = (len >>> 16) & 0xff;
  raw[4] = (len >>> 8) & 0xff;
  raw[5] = len & 0xff;
  raw.set(bytes, 6);
  raw[6 + bytes.length] = sumChecksum(raw, 6 + bytes.length);

  const escaped = escapeSpecials(raw);
  const frame = new Uint8Array(escaped.length + 2);
  frame[0] = START_MARKER;
  frame.set(escaped, 1);
  frame[frame.length - 1] = END_MARKER;

  if (frame.length > MAX_BLUETOOTH_MESSAGE_SIZE) {
    throw new Error('Exceeded the max bluetooth message size, chunked messages are unsupported');
  }
  return frame;
}

/**
 * Unpacks the inner body of a frame (bytes strictly between START_MARKER and END_MARKER).
 */
export function unpackBtMessage(body) {
  const src = body instanceof Uint8Array ? body : Uint8Array.from(body);
  const unescaped = unescapeSpecials(src);

  // 1 (type) + 1 (seq) + 4 (size) + 1 (checksum) = 7 bytes minimum.
  if (unescaped.length < 7) {
    throw new RecoverableError('Invalid message: Smaller than the minimum message size', true);
  }

  const dataSize =
    ((unescaped[2] << 24) | (unescaped[3] << 16) | (unescaped[4] << 8) | unescaped[5]) >>> 0;

  if (dataSize > unescaped.length - 7) {
    throw new RecoverableError('Invalid message: declared size exceeds received data', true);
  }
  if (dataSize !== unescaped.length - 7) {
    throw new RecoverableError('Invalid message: trailing data after checksum', true);
  }

  const expectedChecksum = sumChecksum(unescaped, 6 + dataSize);
  if (unescaped[6 + dataSize] !== expectedChecksum) {
    throw new RecoverableError('Invalid checksum!', true);
  }

  return {
    dataType: unescaped[0],
    seqNumber: unescaped[1],
    payload: unescaped.slice(6, 6 + dataSize),
  };
}

export function serializeNcAndAsmSetting(
  ncAsmEffect,
  ncAsmSettingType,
  ncValue,
  asmSettingType,
  asmId,
  asmLevel
) {
  if (asmLevel < 0 || asmLevel > MAX_AMBIENT_SOUND_LEVEL_V1) {
    throw new Error('Ambient sound level must be between 0 and 20');
  }
  return new Uint8Array([
    COMMAND_TYPE.NCASM_SET_PARAM,
    NC_ASM_INQUIRED_TYPE.NOISE_CANCELLING_AND_AMBIENT_SOUND_MODE,
    ncAsmEffect & 0xff,
    ncAsmSettingType & 0xff,
    ncValue & 0xff,
    asmSettingType & 0xff,
    asmId & 0xff,
    asmLevel & 0xff,
  ]);
}

export function serializeNcAndAsmSettingV2(
  ncAsmEffect,
  ncAsmSettingType,
  voicePassthrough,
  asmLevel
) {
  return new Uint8Array([
    COMMAND_TYPE.NCASM_SET_PARAM,
    0x17,
    0x01,
    ncAsmEffect & 0xff,
    ncAsmSettingType & 0xff,
    voicePassthrough & 0xff,
    asmLevel & 0xff,
  ]);
}

export function serializeVptSetting(type, preset) {
  return new Uint8Array([
    COMMAND_TYPE.VPT_SET_PARAM,
    type & 0xff,
    preset & 0xff,
  ]);
}
