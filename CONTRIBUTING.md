# Contributing to SonyBridge

Thanks for helping! SonyBridge talks to Sony headphones with a reverse-engineered protocol, so the most
valuable contributions come from people with real hardware: **device reports, fixes for your model, and
testing**. Code, docs and packaging help is just as welcome.

New here? Look for issues labelled
[`good first issue`](https://github.com/AmitRajput-Dev/SonyBridge/labels/good%20first%20issue) or
[`help wanted`](https://github.com/AmitRajput-Dev/SonyBridge/labels/help%20wanted), and comment that you're
taking one so nobody duplicates the work.

## Ways to help

- **Report your headphones.** Open a [device report](https://github.com/AmitRajput-Dev/SonyBridge/issues/new?template=device_report.yml)
  saying which features work on your model and firmware. This is how the supported-devices table gets filled in.
- **Report a bug** with the [bug template](https://github.com/AmitRajput-Dev/SonyBridge/issues/new?template=bug_report.yml).
- **Fix or add support for your model.** Most model quirks are a few bytes in `Client/Headphones.cpp`.
- **Docs and packaging**: troubleshooting notes, Linux/Windows packages.

## Building

```sh
git clone --recurse-submodules https://github.com/AmitRajput-Dev/SonyBridge.git
```

- **macOS app:** open `Client/macos/SonyHeadphonesClient.xcodeproj` in Xcode and run.
- **Windows / Linux:** CMake from `Client/`; see *Build from source* in the README. If CMake can't find
  `imgui/imgui.cpp`, run `git submodule update --init --recursive`.

## Layout

| Path | What lives there |
|------|------------------|
| `Client/Headphones.cpp`, `CommandSerializer.cpp`, `BluetoothWrapper.cpp` | Protocol core (C++20), shared by every platform |
| `Client/macos/` | macOS connector, Objective-C++ bridge, SwiftUI app (themes, menu-bar panel) |
| `Client/windows/`, `Client/linux/`, `CrossPlatformGUI.cpp` | Windows/Linux connectors and the Dear ImGui UI |
| `Client/tests/` | Offline protocol tests (no headphones needed) |

## Tests

The protocol tests run against fake headsets, so you don't need hardware:

```sh
sh Client/tests/run-macos.sh
```

Add a test when you change how a command is built or a reply is parsed, ideally with bytes captured from
a real device.

## The one protocol rule

Sony has two protocol generations, and **the same opcode can mean different things on each**. The classic
example: `0x22` reads the battery on newer (v2) headsets but **powers off** older (v1) ones like the
WH-1000XM4. So:

- Choose commands by `getProtocolVersion()`, never by guessing.
- Only send a SET for a feature after the headset has answered its GET (see `probeCapabilities()`).
- Never send writes on connect or from a poll unless they're already proven safe on that generation.

If you're not sure a byte sequence is safe on a model you can't test, say so in the PR. That's fine.

## Pull requests

- Keep PRs small and focused; separate fixes from new features.
- Say **which headphones and firmware you tested on** (or that you couldn't), and include protocol hex dumps
  for new commands (build with the `SHC_DEBUG_PROTOCOL` preprocessor flag, e.g. `GCC_PREPROCESSOR_DEFINITIONS='$(inherited) SHC_DEBUG_PROTOCOL=1'`,
  and the macOS connector prints every frame sent and received).
- CI builds macOS, Windows and Linux on every PR.

Your name stays on your commits: PRs are merged, not squashed, and authorship is kept when commits are
picked from a larger PR.
