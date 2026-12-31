# Wired Retro Keyboard (2dc8:5200), interface 02

HID usage page 0x008C, usage 1. Reports are 33 bytes, zero padded. Output 52, input 54. Values are hex.

| Send | Reply | Meaning | Status |
| --- | --- | --- | --- |
| 52 76 FF | 54 E4 08 | Hello. Only sent if a quiet read gets no answer | Confirmed on our keyboard |
| 52 80 | 54 80 LEN 00 name | Profile name | Confirmed on our keyboard |
| 52 81 | 54 81 (position, type) pairs | Mapped keys. Last byte 01 means another packet follows | Confirmed on our keyboard, single packet only |
| 52 83 POS | 54 83 POS type b1 b2 | One key's action | Confirmed on our keyboard for media keys |

- LEN is the name's length in bytes. The name is UTF-16 big-endian from byte 4. "GOGO" is 08.
- Type 07 is a keyboard key, 0C a media or app key, 01 a mouse button.
- Media codes are low byte first: `0C B6 00` is usage 00B6, previous track.
- 6C is the built-in B key and 6D the built-in A key.
- 75, 74, 73, 72, 71, 70, 6F and 6E are the eight plug-in buttons, two per jack. Aryaman73 confirmed 75 (left) and 74
  (right) on one pad with PID 5200, firmware 1.7.7r (goncalor/8bitdo-kbd-mapper issue 7); the rest come from 8BitDo's
  own table. The app finds out which is which by numbering them and asking for presses.
  Confirmed on our keyboard: all eight can be set, and a pad in jack Y and a single button in jack X both responded.
- Giving a plug-in button `07 00 00` removes it from the mapped list instead of storing "nothing". Confirmed on our keyboard for 6E.
- Jack codes (left button, right button). Y: 6F, 6E, confirmed on our keyboard with a dual pad. X: 71 for a single button,
  confirmed on our keyboard, so probably 71, 70. By the same pattern B is probably 73, 72 and A 75, 74, not yet confirmed.
- Super Stick and Super ABXY use two plugs (four buttons). A single Super Button uses one.
- The jacks run Y, X, B, A from left to right, seen from the front.
- Others report that profile mappings only act while the profile light is on, and that star-button mappings are
  stored separately and not visible here.

## Changing one key (confirmed on our keyboard by reading back)

1. `52 76 FF`, reply `54 E4 08`
2. `52 FA 03 0C 00 AA 09 71 POS type b1 b2`, reply `54 E4 08` (set) or `54 E4 07` (old one cleared, send again)
3. `52 76 A5`, reply `54 E4 08`

Setting an ordinary key to itself clears its mapping. `07 00 00` makes a key do nothing.

## Naming the profile (reported by others, untested here)

`52 70 LEN 00 name`, reply `54 E4 08`. LEN is the name's length in bytes and must never be zero, because that deletes
the profile. The keyboard holds one active software profile, so 8BitRedo keeps the others and swaps them in.

**Hello may pause custom keys.** On our keyboard, B and A worked after a replug with the app closed, but seemed dead after the
app had sent `52 76 FF`. Not proven yet. Others report the official software reads without it.

**Danger:** `52 70` deletes the profile. Reading only allows the four messages in the table. During a change,
`core/writer.py` also allows the exact messages for that one key. Everything else is blocked.

Facts cross-checked against goncalor/8bitdo-kbd-mapper and paulocezarvjr/8bitdo-linux. No code copied.

## Shortcuts and macros

**Shortcuts with one modifier** are ordinary key settings: `07 MODIFIER KEY`, so `07 e0 06` is Ctrl + C. Confirmed on real
hardware by [8db-retro-config](https://github.com/Aryaman73/8db-retro-config), which also found that only one modifier fits.

**Macros** have their own store in the active profile, up to 8, one per key. Not yet confirmed on our own keyboard.
The write layout follows USB recordings of 8BitDo's own app in [8-retro-kbd-ctl](https://github.com/paulguy/8-retro-kbd-ctl)
(`findings.txt`, MIT), and our tests check against them byte for byte. After report ID 52:

| Message | Meaning |
|---|---|
| `82` | list: groups of four bytes, key first |
| `84 KEY`, `86 KEY` | read a macro's name, and its steps |
| `74 KEY LENGTH 00 name` | write the name (UTF-16, big end first). Answered |
| `76 KEY MORE OFFSET(2) SIZE data` | write the steps. Only the last piece is answered |
| `77 KEY c8` | delete a macro. Answered |

The steps' data is `01 REPEATS(2) COUNT`, then three bytes a step: `81 key` down, `01 key` up, `83` and `03` the same for
modifiers, `0f ms(2)` wait. Up to seven steps go in one piece marked size 1a. Longer ones send 25 bytes, then 24 at a time, and
the last size is rounded up to a multiple of 4.

Every change reads all macros first and afterwards. If the list can't be read, macros are never written or deleted.
F13 to F24 are 68 to 73, as in the USB standard. Our own early notes had them wrong.
