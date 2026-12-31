# Adding hardware

- `web/js/core/` talks to devices and knows nothing about the page.
- `web/js/ui/` draws the pages.
- `web/data/` and `web/tests/` hold real recordings and a simulated keyboard. Never fill gaps with invented replies.

To add a model:

1. Find it in `web/js/data/catalog.js` and record progress in `ours`. Use "verified" only for a feature and connection
   you tested on real hardware.
2. Write a protocol module like `web/js/core/protocol.js`, with its own list of allowed messages.
3. Add tests that run without the hardware.

Write your own code from protocol facts, or check the licence before copying from another project.
Every device has its own drawing, made in code in `web/js/ui/`. Draw new ones the same way, and don't use photos or 8BitDo's product images.
