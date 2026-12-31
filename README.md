# 8BitRedo

Customise your 8BitDo keyboard and controller on Linux, without needing Windows.

A community project. It isn't made or endorsed by 8BitDo.

![The keyboard page, showing a drawn Retro Keyboard with custom keys marked](docs/images/keyboard.png)

## What it does

- **Keys and plug-in Super Buttons:** single actions, shortcuts like Ctrl + C, and macros
- **Buttons that open things:** an app, a folder or a website, on KDE Plasma with the desktop app
- **Homemade buttons:** give your own plug-in button a name and colour
- **Ultimate 2 Wireless controller:** buttons, back paddles, sticks, triggers, vibration, lights and its three profiles, which you can copy between
- **Profiles:** save as many keyboard profiles as you like and swap them in
- **Key and button tests:** see every press light up, including over Bluetooth
- **Cheat sheet:** one page showing what every custom key does, to print or save as a PDF
- **Safety first:** a backup before every change, and a full read-back afterwards

It never updates firmware. That belongs to 8BitDo's own software.

![The controller page, with the left back paddle set to A](docs/images/controller.png)

## What works so far

This is a beta. "Confirmed" means tried on real hardware by us.

| | Retro Mechanical Keyboard (87 keys, by cable) | Ultimate 2 Wireless |
|---|---|---|
| Detects it | Confirmed | Confirmed by cable |
| Reads its settings | Confirmed | Built, not confirmed yet |
| Changes buttons | Confirmed | Built, not confirmed yet |
| Backs up and restores | Confirmed | Built, not confirmed yet |
| Key or button test | Confirmed | Confirmed |
| Shortcuts | Built, not confirmed yet | Not applicable |
| Buttons that open things | Built, not confirmed yet | Not applicable |
| Macros | Built, not confirmed yet | Not supported yet |

The app also lists every other device 8BitDo's own software can customise. Own one? Plug it in, open its page and press **Help add this device**, or [write the code](CONTRIBUTING.md).

## Install

**Debian and Ubuntu:** download the `.deb` from the Releases page, then:

    sudo apt install ./8bitredo_*.deb

It adds 8BitRedo to your app menu and gives you permission to use the devices, so the app itself never runs as administrator.
It works without internet.

**In a browser:** Chrome, Chromium, Edge and similar can run it too. Firefox and Safari can't talk to USB devices.

    python3 -m http.server -d web --bind 127.0.0.1 8080      # then open http://localhost:8080

Close 8BitDo's own software before connecting. For the keyboard, use the USB cable and turn its left dial to Off.

## Build and test

    python3 desktop/build_deb.py               # makes dist/8bitredo_*.deb
    cd web && npm test                         # needs Node 22 or newer
    node --test desktop/desktop.test.js
    python3 desktop/test_padgrab.py

- `web/` the app: plain HTML, CSS and JavaScript with no build step
- `web/js/core/` talks to devices and never touches the page
- `desktop/` the Electron wrapper and installer
- `packaging/linux/` the permission rule
- `docs/` how the [keyboard](docs/protocol.md) and [controller](docs/ultimate2.md) talk

## Good to know

- Use it at your own risk. We're careful, but this isn't official software.
- On KDE, a key test pauses your desktop's own shortcuts, then puts them back even if the app crashes.
- Buttons that open things use the spare keys F14 to F18, so you can have five. Remove any you no longer want in Settings before uninstalling.
- Macros can be read back from the keyboard, so don't put passwords in them.
- Psst: some codes from the 80s still work on the controller page.

## Licence

[MIT](LICENSE). See [CREDITS.md](CREDITS.md) for the people whose research made this possible.
