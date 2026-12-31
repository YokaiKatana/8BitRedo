# Credits

8BitRedo's code is its own, but it stands on what other people worked out and shared.

| Project | What we learned from it |
|---|---|
| [8bitdo-ultimate2-linux](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux), Miguel Sanz and contributors, MIT | How the Ultimate 2 Wireless stores its settings. One of our tests uses bytes from its test data |
| [8-retro-kbd-ctl](https://github.com/paulguy/8-retro-kbd-ctl), paulguy, MIT | USB recordings of 8BitDo's app saving keyboard macros. Our tests check against them |
| [8bitdo-kbd-mapper](https://github.com/goncalor/8bitdo-kbd-mapper), goncalor, GPL-3.0 | How the Retro Keyboard changes keys. No code used |
| [8db-retro-config](https://github.com/Aryaman73/8db-retro-config), Aryaman73, GPL-3.0 | Shortcuts and plug-in button codes on real hardware. No code used |
| [8bitdo-linux](https://github.com/paulocezarvjr/8bitdo-linux), paulocezarvjr | Reading macros back. No code used |

The desktop app runs on [Electron](https://www.electronjs.org), whose own licences are included in the installer.

8BitDo and the names of its products belong to 8BitDo. This project isn't made or endorsed by them.

## Notice for the MIT-licensed test data

Copyright (c) 2026 Miguel Sanz (`web/tests/ultimate2.test.js`, expected bytes for a fresh profile).
Copyright paulguy (`web/tests/macros.test.js`, recorded messages).

The permission and warranty text in [LICENSE](LICENSE) applies to these as well.
