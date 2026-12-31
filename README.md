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

## What's been tested

This is a beta. ✅ means we've tried it on the real thing. 🧪 means it's built, but **needs an owner to test it**.

| | Retro Mechanical Keyboard (87 keys, by cable) | Ultimate 2 Wireless (by cable) |
|---|---|---|
| Recognises it | ✅ | ✅ |
| Key or button test | ✅ | ✅ |
| Reads its settings | ✅ | 🧪 |
| Backs up and restores | ✅ | 🧪 |
| Changes buttons | ✅ Plug-in buttons, 🧪 ordinary keys | 🧪 |
| Profiles | 🧪 | 🧪 |
| Shortcuts and macros | 🧪 | Not yet |
| Buttons that open things | 🧪 | Not applicable |
| Lights | Not applicable | 🧪 |

**Every other 8BitDo device is untested.** The app lists 50 more, from the Retro 108 keyboard to the arcade sticks.
See the [full list of tested and untested devices](docs/devices.md).

**Can you help?** Plug yours in, open its page in the app and press **Help add this device**.
If you have one of the two above, [tell us how the 🧪 parts went](https://github.com/YokaiKatana/8BitRedo/issues). You can also [write the code](CONTRIBUTING.md).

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
