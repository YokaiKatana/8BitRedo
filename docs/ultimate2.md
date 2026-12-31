# Ultimate 2 Wireless

What 8BitRedo relies on, in `web/js/core/ultimate2.js`. The protocol was worked out by Miguel Sanz and
contributors in [8bitdo-ultimate2-linux](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux) (MIT licence).
Our code is written separately. A few expected bytes in our tests come from that project's test data.
**Reading and writing are not yet confirmed on our own hardware.** Only detection by cable is (2dc8:310b, Xbox mode).

- Settings connection: usage page FF7A by cable, FFA0 through the receiver (2dc8:6013). 64-byte reports, 81 out, 02 in.
- One 1592-byte block holds three profiles. It is read and written in 45-byte pieces, then committed (command 6, sub 123).
- Edits are made to a copy of the block just read, so settings we don't understand are sent back unchanged.
- The controller only answers while something listens to its buttons. The desktop app holds `/dev/input/jsN` open during a job.
- Bytes 12-15 (checksum) and 18-19 (current profile) can change by themselves, so comparisons skip them.
- Live lights send only the chosen style's colour bytes and the style number, without the commit message. **Whether the
  controller shows them before a commit is our assumption, not yet confirmed.** The stored colours are sent back afterwards.
- The button test uses the browser's gamepad reading, not this protocol. Star, L4, R4, PL and PR have no signal of their own in Xbox mode.
- Over Bluetooth (2dc8:6012) there is no settings connection, but Linux sees L4, R4, PL and PR as buttons of their own. The
  desktop app's button test reads them: codes 704, 705, 309 and 306, worked out from the report layout and not yet confirmed.

## Never sent
Macro step reads, writes or erases (102-104). Erasing the wrong area can wipe the controller's Bluetooth pairings.
Firmware messages. Anything outside the short list in `Ultimate2.#allowed`.
