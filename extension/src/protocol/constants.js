// Sony MDR protocol constants & enums, ported directly from SonyBridge Client/Constants.h.

export const MAX_BLUETOOTH_MESSAGE_SIZE = 2048;
export const START_MARKER = 0x3e; // '>' (62)
export const END_MARKER = 0x3c;   // '<' (60)

// Web Serial requires lowercase canonical Bluetooth UUID strings.
export const SERVICE_UUID_V1 = '96cc203e-5068-46ad-b32d-e316f5e069ba';
export const SERVICE_UUID_V2 = '956c7b26-d49a-4ba8-b03f-b17d393cb6e2';

export const ProtocolVersion = Object.freeze({
  V1: 'v1',
  V2: 'v2',
});

export const DATA_TYPE = Object.freeze({
  DATA: 0,
  ACK: 1,
  DATA_MC_NO1: 2,
  DATA_ICD: 9,
  DATA_EV: 10,
  DATA_MDR: 12,
  DATA_COMMON: 13,
  DATA_MDR_NO2: 14,
  SHOT: 16,
  SHOT_MC_NO1: 18,
  SHOT_ICD: 25,
  SHOT_EV: 26,
  SHOT_MDR: 28,
  SHOT_COMMON: 29,
  SHOT_MDR_NO2: 30,
  LARGE_DATA_COMMON: 45,
});

export const V1Command = Object.freeze({
  INIT_REQUEST: 0x00,
  INIT_REPLY: 0x01,
  FW_GET: 0x04,
  FW_RET: 0x05,
  BATTERY_GET: 0x10,
  BATTERY_RET: 0x11,
  CODEC_GET: 0x18,
  CODEC_RET: 0x19,
  POWER_OFF: 0x22,
  EQ_GET: 0x56,
  EQ_RET: 0x57,
  EQ_SET: 0x58,
  AMBIENT_GET: 0x66,
  AMBIENT_RET: 0x67,
  AMBIENT_SET: 0x68,
  DSEE_GET: 0xe6,
  DSEE_RET: 0xe7,
  DSEE_SET: 0xe8,
  BTNMODE_GET: 0xf6,
  BTNMODE_RET: 0xf7,
  BTNMODE_SET: 0xf8,
  SUB_AUTO_POWER_OFF: 0x04,
  SUB_SPEAK_TO_CHAT: 0x05,
  MANUAL_EQ: 0xff,
});

export const V2Command = Object.freeze({
  INIT_REQUEST: 0x00,
  INIT_REPLY: 0x01,
  BATTERY_GET: 0x22,
  BATTERY_RET: 0x23,
  BATTERY_NTFY: 0x25,
  BATTERY_SUB_SINGLE: 0x00,
  BATTERY_SUB_DUAL2: 0x01,
  BATTERY_SUB_DUAL: 0x09,
  BATTERY_SUB_CASE: 0x0a,
  EQ_GET: 0x56,
  EQ_RET: 0x57,
  EQ_SET: 0x58,
  DSEE_GET: 0xe6,
  DSEE_RET: 0xe7,
  DSEE_SET: 0xe8,
  FW_GET: 0x04,
  FW_RET: 0x05,
  CODEC_GET: 0x12,
  CODEC_RET: 0x13,
  APO_GET: 0x26,
  APO_RET: 0x27,
  APO_SET: 0x28,
  BTNMODE_GET: 0xf6,
  BTNMODE_RET: 0xf7,
  BTNMODE_SET: 0xf8,
  SUB_ADAPTIVE_VOLUME: 0x0a,
  SUB_SPEAK_TO_CHAT: 0x0c,
  NCASM_TYPE: 0x17,
  NCASM_TYPE_XM6: 0x19,
  EQ_TEN_BAND: 0x04,
  INIT_REPLY_TABLE2_INDEX: 7,
  GS_GET_CAPABILITY: 0xd0,
  GS_RET_CAPABILITY: 0xd1,
  GS_GET_PARAM: 0xd6,
  GS_RET_PARAM: 0xd7,
  GS_SLOT_FIRST: 0xd1,
  GS_SLOT_LAST: 0xd4,
  GS_DISPLAY_LANGUAGE_ENGLISH: 0x01,
  GS_SET_PARAM: 0xd8,
  SYSCTL_SET: 0x98,
  SUB_SYSCTL_MULTIPOINT: 0x06,
});

export const V2Table2Command = Object.freeze({
  SUPPORT_FUNCTION_GET: 0x06,
  SUPPORT_FUNCTION_RET: 0x07,
  PERI_GET_PARAM: 0x36,
  PERI_RET_PARAM: 0x37,
  PERI_SET_PARAM: 0x38,
  PERI_NTFY_PARAM: 0x39,
  PERI_SET_EXTENDED_PARAM: 0x3c,
  PERI_NTFY_EXTENDED_PARAM: 0x3d,

  RESULT_SUCCESS: 0x00,
  RESULT_FAIL: 0x01,
  RESULT_FAIL_CALLING: 0x02,
  RESULT_FAIL_A2DP_NOT_CONNECTED: 0x03,
  RESULT_FAIL_VOICE_ASSISTANT: 0x04,
  RESULT_NO_CONFIRMATION: -1,

  PERI_DEVICES_CLASSIC: 0x00,
  PERI_SOURCE_SWITCH: 0x01,
  PERI_DEVICES_WITH_COD: 0x02,

  FN_DEVICES_CLASSIC: 0x30,
  FN_SOURCE_SWITCH: 0x31,
  FN_DEVICES_WITH_COD: 0x32,
  FN_DEVICES_WITH_COD_LE: 0x33,

  BT_ADDRESS_LENGTH: 17,
});

export const EQ_PRESET = Object.freeze({
  OFF: 0x00,
  BRIGHT: 0x10,
  EXCITED: 0x11,
  MELLOW: 0x12,
  RELAXED: 0x13,
  VOCAL: 0x14,
  TREBLE_BOOST: 0x15,
  BASS_BOOST: 0x16,
  SPEECH: 0x17,
  MANUAL: 0xa0,
});

export const NC_ASM_INQUIRED_TYPE = Object.freeze({
  NO_USE: 0,
  NOISE_CANCELLING: 1,
  NOISE_CANCELLING_AND_AMBIENT_SOUND_MODE: 2,
  AMBIENT_SOUND_MODE: 3,
});

export const NC_ASM_EFFECT = Object.freeze({
  OFF: 0,
  ON: 1,
  ADJUSTMENT_IN_PROGRESS: 16,
  ADJUSTMENT_COMPLETION: 17,
});

export const NC_ASM_SETTING_TYPE = Object.freeze({
  ON_OFF: 0,
  LEVEL_ADJUSTMENT: 1,
  DUAL_SINGLE_OFF: 2,
});

export const NC_ASM_SETTING_TYPE_V2 = Object.freeze({
  NOISE_CANCELLING: 0,
  AMBIENT_SOUND: 1,
});

export const ASM_SETTING_TYPE = Object.freeze({
  ON_OFF: 0,
  LEVEL_ADJUSTMENT: 1,
});

export const ASM_ID = Object.freeze({
  NORMAL: 0,
  VOICE: 1,
});

export const NC_DUAL_SINGLE_VALUE = Object.freeze({
  OFF: 0,
  SINGLE: 1,
  DUAL: 2,
});

export const COMMAND_TYPE = Object.freeze({
  VPT_SET_PARAM: 72,
  NCASM_SET_PARAM: 104,
});

export const SOUND_POSITION_PRESET = Object.freeze({
  OFF: 0,
  FRONT_LEFT: 1,
  FRONT_RIGHT: 2,
  FRONT: 3,
  REAR_LEFT: 17,
  REAR_RIGHT: 18,
  OUT_OF_RANGE: -1,
});

export const VPT_INQUIRED_TYPE = Object.freeze({
  NO_USE: 0,
  VPT: 1,
  SOUND_POSITION: 2,
});

export const MINIMUM_VOICE_FOCUS_STEP = 2;
export const MAX_AMBIENT_SOUND_LEVEL_V1 = 20;

export class RecoverableError extends Error {
  constructor(message, shouldDisconnect = false) {
    super(message);
    this.name = 'RecoverableError';
    this.shouldDisconnect = shouldDisconnect;
  }
}
