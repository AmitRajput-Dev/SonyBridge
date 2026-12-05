# SonyBridge Chrome Extension (No Admin Required)

A pure Manifest V3 Chrome Extension port of [SonyBridge](https://github.com/AmitRajput-Dev/SonyBridge) that communicates directly with Sony headphones over **Bluetooth Classic RFCOMM** using Chrome's **Web Serial API** (`navigator.serial`) — **no native binary, no Native Messaging host, no drivers, and no administrator permissions required**.

## Why No Admin Permission Is Needed

- **Zero OS installation:** Runs entirely inside Chrome as an unpacked extension (or Chrome Web Store package).
- **Direct Bluetooth RFCOMM in the browser:** Chrome's Web Serial API exposes paired Bluetooth Classic RFCOMM services when requested with Sony's vendor service UUIDs (`96cc203e-5068-46ad-b32d-e316f5e069ba` for v1 and `956c7b26-d49a-4ba8-b03f-b17d393cb6e2` for v2).
- **Side Panel UI:** Clicking the toolbar icon opens a Chrome Side Panel so Chrome's native Bluetooth port picker never closes the extension UI. You can also pop it out to a full two-column browser tab.

## Install & Run (Unpacked)

1. Pair and connect your Sony headphones in your OS Bluetooth settings (Windows / macOS / Linux / ChromeOS).
   - Keep audio playing or active so the headset keeps its control link awake.
   - Close any other Sony control app (like native SonyBridge or Sound Connect) since only one client can hold the RFCOMM channel at once.
2. Open `chrome://extensions` in Google Chrome or Microsoft Edge.
3. Enable **Developer mode** (top-right toggle — does not require OS admin rights).
4. Click **Load unpacked** and select this `extension/` folder.
5. Click the **SonyBridge** extension icon to open the Side Panel, then click **Connect Headphones** and choose your headset in Chrome's Bluetooth serial picker.

> **Note for managed work computers:** Loading an unpacked extension does not require Windows/macOS administrator privileges, though some corporate Chrome policies (`ExtensionInstallBlocklist` or `DeveloperToolsAvailability`) can restrict unpacked extensions or Web Serial at the browser policy level.

## Supported Features

- **Dual-protocol (v1 & v2)** auto-detected via the Bluetooth Service Class ID (with fallback if omitted)
- **Ambient Sound Control:** Off · Noise Cancelling · Ambient Sound (levels 1–20 on v2, 1–19 on v1) + Focus on Voice + live headset button sync
- **Equalizer:** Presets + Manual 5-band + Clear Bass (and 10-band EQ + `0x19` NCASM auto-detection for WH-1000XM6) with live SVG curve preview
- **DSEE Upscaling** toggle
- **Battery:** Single level + charging indicator, plus per-earbud (L/R) and case readouts for TWS models
- **Capability-gated extras:** Firmware, Codec (SBC/AAC/LDAC/aptX), Auto Power-Off, Speak-to-Chat, Adaptive Volume Control, V1 Virtual Sound (VPT/Surround)
- **Multipoint (v2):** View connected/paired devices, switch playback target, pin playback, toggle 2-device connection, and inspect raw hex diagnostics
- **Three themes:** Refined Dark · Native Glass · Sony Signature

## Running Tests

Protocol conformance and state-machine tests run with Node.js (v18+):

```sh
node --test extension/tests/*.test.mjs
```
