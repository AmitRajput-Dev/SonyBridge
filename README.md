<div align="center">

<img src="docs/banner.svg" alt="SonyBridge" width="100%">

<br/>

**An unofficial, open-source desktop app for Sony headphones — Noise Cancelling, Ambient Sound, EQ, DSEE and battery, without the phone.**

<br/>

[![Build](https://github.com/AmitRajput-Dev/SonyBridge/actions/workflows/cmake.yml/badge.svg)](https://github.com/AmitRajput-Dev/SonyBridge/actions/workflows/cmake.yml)
[![Release](https://img.shields.io/github/v/release/AmitRajput-Dev/SonyBridge?include_prereleases&sort=semver)](https://github.com/AmitRajput-Dev/SonyBridge/releases)
[![Downloads](https://img.shields.io/github/downloads/AmitRajput-Dev/SonyBridge/total?color=success)](https://github.com/AmitRajput-Dev/SonyBridge/releases)
[![Stars](https://img.shields.io/github/stars/AmitRajput-Dev/SonyBridge?style=flat)](https://github.com/AmitRajput-Dev/SonyBridge/stargazers)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)

<br/>

[![Download for macOS](https://img.shields.io/badge/Download-macOS-000000?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/AmitRajput-Dev/SonyBridge/releases/latest)
[![Windows Beta](https://img.shields.io/badge/Windows-Beta-0078D6?style=for-the-badge&logo=windows11&logoColor=white)](https://github.com/AmitRajput-Dev/SonyBridge/releases/tag/v0.4.0-beta1)
[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/AmitRajput-Dev)
[![Donate via Razorpay](https://img.shields.io/badge/Donate-Razorpay-3395FF?style=for-the-badge&logo=razorpay&logoColor=white)](https://razorpay.me/@amitpratapsingrajput)

<br/>

**[Features](#-features)** · **[Download](#-download)** · **[How it works](#-how-it-works)** · **[Contributing](#-contributing)** · **[Credits](#-credits)**

<br/>

<img src="docs/screenshots/themes.png" width="100%" alt="SonyBridge in its three themes: Refined Dark, Native Glass and Sony Signature">

<sub>Three looks, one app: <b>Refined Dark</b> · <b>Native Glass</b> (follows light/dark) · <b>Sony Signature</b> — pick one under ⋯ → Appearance.</sub>

</div>

---

## Why

Sony locks headphone settings behind their mobile-only *Sound Connect* app. If you live on a laptop,
you're stuck. SonyBridge talks to the headphones directly over Bluetooth RFCOMM using Sony's
reverse-engineered binary protocol — no phone required.

The original [SonyHeadphonesClient](https://github.com/Plutoberth/SonyHeadphonesClient) only spoke Sony's
**first-generation** protocol, so newer headsets (WH-CH720N, XM4/XM5, WF-series, LinkBuds…) just timed
out on connect. SonyBridge adds full **second-generation ("v2") protocol** support, a native SwiftUI app
on macOS, and a matching modern UI on Windows/Linux.

## ✨ Features

- 🎚️ **Ambient Sound Control** — Noise Cancelling · Ambient Sound (0–20 levels) · Off
- 🗣️ **Focus on Voice** passthrough
- 🎛️ **Equalizer** — presets *and* a full **Manual mode** with 5 bands + Clear Bass (10 bands on the WH-1000XM6), with a live curve preview
- ✨ **DSEE** — Sony's audio upscaling for compressed sources
- 🔋 **Battery level** — live percentage, including **per-earbud + case** for TWS models
- 🎧 **Codec & firmware** readout
- 🧩 **Capability-gated extras** — Auto Power-Off · Speak-to-Chat · Adaptive Volume (only shown when your device supports them)
- 🖼️ **Device hero image** — your headphones' official Sony product render
- 🔄 **Live button sync** — changes made on the headset reflect in the app
- 🔌 **Auto-connect** to your already-paired Sony headset
- 🍫 **Menu-bar quick controls** — click the menu-bar icon for mode, ambient level, Focus on Voice, EQ preset, battery and playback pinning without opening the window (right-click for the menu)
- ↔️ **Resizable window** — a tall single column by default; widen it past 720pt for a two-column layout
- 📱 **Multipoint** — see which devices are connected, switch playback between them, pin playback to this Mac, and turn "Connect to 2 devices" on or off
- 🧬 **Dual-protocol** — auto-detects and speaks either protocol generation
- 🌑 **Modern UI** — three themes on macOS (Refined Dark, Native Glass, Sony Signature), shaped after Sony's own app; Dear ImGui on Windows/Linux

<details>
<summary><b>📸 Full screenshots</b></summary>
<br/>

| Refined Dark | Native Glass (light) | Native Glass (dark) | Sony Signature |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/refined-dark.png" width="200" alt="Refined Dark theme"> | <img src="docs/screenshots/native-glass-light.png" width="200" alt="Native Glass theme, light"> | <img src="docs/screenshots/native-glass-dark.png" width="200" alt="Native Glass theme, dark"> | <img src="docs/screenshots/sony-signature.png" width="200" alt="Sony Signature theme"> |

**Wide window (two columns)**

<img src="docs/screenshots/wide-refined-dark.png" width="100%" alt="Two-column window, Refined Dark">

| Menu-bar panel: Refined Dark | Native Glass | Sony Signature |
| :---: | :---: | :---: |
| <img src="docs/screenshots/panel-refined-dark.png" width="240" alt="Menu-bar quick controls, Refined Dark"> | <img src="docs/screenshots/panel-native-glass-light.png" width="240" alt="Menu-bar quick controls, Native Glass"> | <img src="docs/screenshots/panel-sony-signature.png" width="240" alt="Menu-bar quick controls, Sony Signature"> |

**WH-1000XM6 ten-band equalizer**

<img src="docs/screenshots/xm6-ten-band-eq.png" width="380" alt="Ten-band equalizer on the WH-1000XM6">

<sub>Rendered from the app's own views; the device list shows placeholder names.</sub>
</details>

## 📥 Download

<table>
<tr>
<th>Platform</th><th>Get it</th><th>Notes</th>
</tr>
<tr>
<td><b>macOS</b></td>
<td>

`brew install --cask amitrajput-dev/tap/sonybridge`

or [**Download .app**](https://github.com/AmitRajput-Dev/SonyBridge/releases/latest)

</td>
<td>macOS 12+ · Apple Silicon &amp; Intel</td>
</tr>
<tr>
<td><b>Windows</b></td>
<td>

[**Download Beta**](https://github.com/AmitRajput-Dev/SonyBridge/releases/tag/v0.4.0-beta1)

</td>
<td>🧪 Beta — testers wanted</td>
</tr>
<tr>
<td><b>Linux</b></td>
<td>

[Build from source](#-build-from-source)

</td>
<td>GLFW/OpenGL build</td>
</tr>
</table>

> 💡 After launching, **connect your headphones in your OS Bluetooth settings first**, then open SonyBridge and hit *Connect*. Keep audio playing — Sony headsets drop the control link when idle to save power.

<details>
<summary><b>macOS install notes (Gatekeeper)</b></summary>

The app is ad-hoc signed (not notarized — no paid Apple Developer account). The Homebrew cask clears the
quarantine flag for you. For a direct download, allow it once:

```sh
xattr -dr com.apple.quarantine /Applications/SonyBridge.app
```

…or right-click the app → **Open** → **Open**. Homebrew also asks you to trust the third-party tap the
first time (`brew trust AmitRajput-Dev/tap`).
</details>

## 🎧 Supported headphones

| Status | Devices |
|--------|---------|
| ✅ **Verified** | WH-CH720N, Sony ULT WEAR (WH-ULT900N) |
| 🟢 **Expected** (v2, over-ear — NC/Ambient/battery/EQ) | WH-1000XM5, WH-1000XM6, WH-XB910N, WH-CH520 |
| 🟡 **v2 earbuds** (controls work; battery format differs) | WF-1000XM4, WF-1000XM5, WF-C700N, LinkBuds S |
| 🔵 **Legacy** (v1 protocol — NC/Ambient only) | WH-1000XM4, WH-1000XM3, WH-1000XM2, WH-XB900N, MDR-XB950BT |

> Only the WH-CH720N is fully hardware-verified. Others share the same protocol family, so the basics
> should work — per-model quirks are untested. Reports and PRs for other devices are very welcome.

## 🚀 Build from source

<details>
<summary><b>macOS (native SwiftUI app)</b></summary>

Requires **Xcode 14+**.

```sh
git clone --recurse-submodules https://github.com/AmitRajput-Dev/SonyBridge.git
open SonyBridge/Client/macos/SonyHeadphonesClient.xcodeproj
```

Then ⌘R.
</details>

<details>
<summary><b>Windows / Linux (Dear ImGui UI)</b></summary>

**Windows** (CMake + MSVC, from a Developer Command Prompt):
```sh
cd Client && mkdir build && cd build
cmake .. && cmake --build . --config Release
```

**Windows tray mode** (optional, for builds from this branch)

Run `SonyBridge.exe --tray` to keep the app running when you close the window.
Click the headphones icon to reopen it, or right-click and choose **Exit SonyBridge** to quit.
To start in the tray at sign-in, put a shortcut in `shell:startup` and append
` --minimized` after the quoted executable path in its Target field.
Launching without either flag keeps the usual close-to-quit behavior.

**Linux** (`sudo apt install libbluetooth-dev libglfw3-dev libdbus-1-dev`):
```sh
cd Client && mkdir build && cd build
cmake .. && cmake --build .
```

Keep the built binary next to its `resources/` folder (device hero images load from `resources/devices/`).
</details>

## 🔬 How it works

Sony headphones expose a vendor RFCOMM/SPP service. Commands are framed as:

```
<START 0x3e> ESCAPE( <TYPE> <SEQ> <4-byte BE length> <PAYLOAD> <checksum> ) <END 0x3c>
```

Two protocol generations exist, distinguished by their SDP service UUID:

- **v1** — `96CC203E-…` — WH-1000XM3 and older
- **v2** — `956C7B26-…` — WH-CH720N, Sony ULT WEAR, XM4/XM5, WF-series, LinkBuds…

SonyBridge tries v1 first, falls back to v2, and remembers which succeeded. The v2 path adds the mandatory
init handshake and per-frame host-ACK the newer devices require, plus battery, EQ and DSEE inquiry commands.
Protocol byte layouts were cross-referenced against
[**GadgetBridge**](https://codeberg.org/Freeyourgadget/Gadgetbridge)'s Sony implementation.

## 🤝 Contributing

Contributions are very welcome — especially **device reports** and **testing on real hardware**.
Start with **[CONTRIBUTING.md](CONTRIBUTING.md)** (build, tests, and the one protocol rule that matters).

- 🎧 **Have Sony headphones?** File a [device report](https://github.com/AmitRajput-Dev/SonyBridge/issues/new?template=device_report.yml): which features work on your model and firmware.
- 🐛 **Found a bug?** Use the [bug report](https://github.com/AmitRajput-Dev/SonyBridge/issues/new?template=bug_report.yml) form.
- 🌱 **First contribution?** Pick a [`good first issue`](https://github.com/AmitRajput-Dev/SonyBridge/labels/good%20first%20issue) or [`help wanted`](https://github.com/AmitRajput-Dev/SonyBridge/labels/help%20wanted) issue.
- 🔧 **Code?** Fork, branch, and open a PR against `main`. CI builds macOS, Windows and Linux on every PR.

## 🙏 Credits

SonyBridge builds directly on the work of:

- [**SonyHeadphonesClient**](https://github.com/Plutoberth/SonyHeadphonesClient) by Plutoberth, Mr-M33533K5 &amp; contributors — the original cross-platform client and protocol foundation
- [**semvis123**](https://github.com/semvis123) — the original macOS port
- [**GadgetBridge**](https://codeberg.org/Freeyourgadget/Gadgetbridge) — reverse-engineered v2 protocol reference

**Community contributors & testers:**

- [**@CrisProCrack**](https://github.com/CrisProCrack) — WH-1000XM4 (v1) connect fix
- [**@Sebsdnl**](https://github.com/Sebsdnl) — Linux/Wayland crash fix &amp; ULT WEAR support
- **u/More_Way_6784**, **@joelslaby** — WH-1000XM4 hardware testing

## ❤️ Support

If SonyBridge is useful to you, consider supporting it — it keeps the reverse-engineering going:

- 🌍 [**GitHub Sponsors**](https://github.com/sponsors/AmitRajput-Dev) — worldwide (cards, one-off or monthly)
- 🇮🇳 [**Razorpay / UPI**](https://razorpay.me/@amitpratapsingrajput) — for supporters in India

Starring the repo helps too. ⭐

## ⚠️ Disclaimer

This project is **not affiliated with, endorsed by, or connected to Sony**. It talks to your headphones
using a reverse-engineered protocol, for interoperability. Use at your own risk.

## 📄 License

[MIT](LICENSE) — original copyright retained; see [Credits](#-credits).
