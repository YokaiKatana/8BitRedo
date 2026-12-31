import importlib.util, json, os, struct, tempfile, threading, time, unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("padgrab", Path(__file__).with_name("padgrab.py"))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)


class Kernel:
    """Stands in for Linux's answers."""
    def __init__(self, triggers=(2, 5)):
        self.calls, self.triggers = [], triggers

    def __call__(self, fd, request, data):
        self.calls.append(request)
        if g.GET_ABS <= request < g.GET_ABS + 64:
            code = request - g.GET_ABS
            low, high = (0, 1023) if code in self.triggers else (-1, 1) if code in (16, 17) else (-32768, 32767)
            return struct.pack("@iiiiii", 0, low, high, 0, 0, 0)
        if request == g.GET_KEYS:
            return bytes(96)
        if request == g.SET_EFFECT:
            struct.pack_into("@h", data, 2, 5)
            self.effect = bytes(data)


class Borrow(unittest.TestCase):
    def test_reads_everything_and_stops_when_told(self):
        events, feed = os.pipe(); commands, order = os.pipe(); lines = []
        kernel = Kernel(); pad = g.Pad(events, ioctl=kernel)
        self.assertEqual(kernel.calls[0], g.GRAB)
        worker = threading.Thread(target=g.run, args=(pad, commands, lambda t: lines.append(json.loads(t))), daemon=True); worker.start()
        send = lambda *all_: os.write(feed, b"".join(g.EVENT.pack(0, 0, *e) for e in (*all_, (0, 0, 0))))
        send((1, 316, 1), (3, 2, 1023), (3, 17, -1), (3, 0, 32767)); time.sleep(.05)
        now = lines[-1]; self.assertEqual(now["down"], ["Home", "LT", "Up"]); self.assertEqual((now["lt"], now["left"][0]), (1, 1)); self.assertAlmostEqual(now["left"][1], 0, 2)
        for i in range(300): send((3, 1, i))
        before = len(lines); time.sleep(.05); self.assertLess(before, 150)                  # fast updates are merged
        send((1, 316, 0), (3, 2, 0), (3, 17, 0)); time.sleep(.05); self.assertEqual(lines[-1]["down"], [])
        os.close(order); worker.join(1); self.assertFalse(worker.is_alive())

    def test_vibration(self):
        r, w = os.pipe(); kernel = Kernel(); pad = g.Pad(w, ioctl=kernel); pad.rumble(0xFFFF, 0)
        kind, effect_id = struct.unpack_from("@Hh", kernel.effect); self.assertEqual((kind, effect_id), (0x50, 5)); self.assertEqual(struct.unpack_from("@HH", kernel.effect, 16), (0xFFFF, 0)); self.assertEqual(struct.unpack_from("@HH", kernel.effect, 10), (700, 0))
        self.assertEqual(g.EVENT.unpack(os.read(r, 99))[2:], (0x15, 5, 1))

    def test_bluetooth_has_its_own_layout_and_four_more_buttons(self):
        r, w = os.pipe(); pad = g.Pad(r, True, ["PR", "PL", "L4", "R4"], Kernel((9, 10)))
        for event in ((1, 306, 1), (1, 309, 1), (1, 704, 1), (1, 705, 1), (3, 9, 1023), (3, 2, 32767), (3, 5, -32768)):
            pad.take(*event)
        now = pad.state(); self.assertEqual(now["down"], ["L4", "PL", "PR", "R4", "RT"]); self.assertEqual((now["right"], now["rt"], now["extra"]), ([1, -1], 1, ["PR", "PL", "L4", "R4"]))
        cable = g.Pad(r, ioctl=Kernel()); cable.take(1, 306, 1); self.assertEqual(cable.state()["down"], [])

    def test_finds_only_the_controller(self):
        def look(rows):
            root = Path(tempfile.mkdtemp()); (root / "class").mkdir()
            for name, vendor, keys, axes in rows:
                at = root / name; (at / "device/capabilities").mkdir(parents=True); (at / "device/id").mkdir()
                for file, value in (("id/vendor", vendor), ("capabilities/key", keys), ("capabilities/abs", axes)):
                    (at / "device" / file).write_text(value + "\n")
                (root / "class" / name).symlink_to(at)
            return g.find(root / "class", Path("/dev/input"))
        cable = f"{1 << 48:x} 0 0 0 0"; words = [0] * 12
        for code in (304, 305, 306, 307, 308, 309, 704, 705): words[11 - code // 64] |= 1 << code % 64
        bluetooth = " ".join(f"{x:x}" for x in words)
        others = [("event1", "2dc8", "ffff", "0"), ("event2", "045e", cable, "3003f"), ("event3", "28de", cable, "3003f")]
        self.assertIsNone(look(others))
        self.assertEqual(look([*others, ("event4", "2dc8", cable, "3003f")]), (Path("/dev/input/event4"), False, []))
        self.assertEqual(look([*others, ("event5", "2dc8", bluetooth, "30627")]), (Path("/dev/input/event5"), True, ["PR", "PL", "L4", "R4"]))


if __name__ == "__main__":
    unittest.main()
