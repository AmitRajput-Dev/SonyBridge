# Troubleshooting

## `brew install --cask sonybridge` fails

The cask lives in the project's tap, not `homebrew/cask`. Use the full name to tap and install it:

```sh
brew install --cask amitrajput-dev/tap/sonybridge
```

See [#9](https://github.com/AmitRajput-Dev/SonyBridge/issues/9).

## macOS: "Apple could not verify…" / app won't open

SonyBridge is ad-hoc signed, not notarized. The Homebrew cask clears the quarantine flag for you.
For a manual download, right-click the app → **Open** → **Open** once. See the
[macOS install notes](../README.md#-download) for the command-line alternative.

## Connect finds nothing or times out

Connect your headphones in your OS Bluetooth settings first, then open SonyBridge and press **Connect**.
Keep audio playing while connecting: Sony headsets can drop the control link when idle to save power.

## ULT WEAR or another headset won't connect over LE Audio

SonyBridge's control link uses classic Bluetooth RFCOMM; it isn't available over an LE Audio-only
connection. Connect using classic Bluetooth rather than LE Audio only, then retry **Connect**.
LE Audio control for the XM6 on Linux is tracked separately in
[#49](https://github.com/AmitRajput-Dev/SonyBridge/issues/49).

## Linux: CMake can't find `imgui/imgui.cpp`

Initialize the submodules from the SonyBridge repository root:

```sh
git submodule update --init --recursive
```

Then rerun CMake using the [build instructions](../README.md#-build-from-source).
See [#24](https://github.com/AmitRajput-Dev/SonyBridge/issues/24).

## Windows: "Couldn't connect: 10049"

This is a known report on some WH-1000XM6 setups, even with the headset connected in Windows and audio
playing. Follow [#27](https://github.com/AmitRajput-Dev/SonyBridge/issues/27) for diagnostics and updates;
there is no confirmed fix in that issue yet.
