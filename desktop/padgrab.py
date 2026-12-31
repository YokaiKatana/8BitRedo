"""Borrows the controller during a button test, so Steam and games don't react to it.

Linux gives one program at a time sole use of a controller. This asks for it, prints what's pressed as
lines of JSON, and gives it back when its input closes. If the app or this helper dies, Linux gives it
back straight away. No permissions are needed beyond the ones any game has.
"""
import fcntl
import json
import os
import select
import struct
import sys
import time
from pathlib import Path

GRAB, SET_EFFECT, GET_ABS, GET_KEYS = 0x40044590, 0x40304580, 0x80184540, 0x80604518
EVENT = struct.Struct("@qqHHi")
SYN, KEY, ABS, FORCE = 0, 1, 3, 0x15
KEYS = {304: "A", 305: "B", 307: "X", 308: "Y", 310: "LB", 311: "RB", 314: "Select", 315: "Start", 316: "Home", 317: "L3", 318: "R3",
        544: "Up", 545: "Down", 546: "Left", 547: "Right"}
AXES = {0: "lx", 1: "ly", 2: "lt", 3: "rx", 4: "ry", 5: "rt", 16: "hx", 17: "hy"}
# Over Bluetooth, or the receiver in D-input mode, it's an ordinary gamepad with its four extra buttons.
EXTRA = {306: "PR", 309: "PL", 704: "L4", 705: "R4"}
PLAIN_AXES = {0: "lx", 1: "ly", 2: "rx", 5: "ry", 9: "rt", 10: "lt", 16: "hx", 17: "hy"}


def text(path):
    try:
        return path.read_text().strip()
    except OSError:
        return ""


def bits(path):
    total = 0
    for word in text(path).split():
        total = total << 64 | int(word, 16)
    return total


def find(sys_root=Path("/sys/class/input"), dev_root=Path("/dev/input")):
    """The controller's own input file: one of ours, with an A button and a stick."""
    for entry in sorted(sys_root.glob("event*")):
        keys, axes = bits(entry / "device/capabilities/key"), bits(entry / "device/capabilities/abs")
        if text(entry / "device/id/vendor") == "2dc8" and keys >> 304 & 1 and axes & 1:
            plain = bool(axes >> 9 & 1 and axes >> 10 & 1)          # separate accelerator and brake axes
            return dev_root / entry.name, plain, [name for code, name in EXTRA.items() if plain and keys >> code & 1]
    return None


class Pad:
    def __init__(self, fd, plain=False, extra=(), ioctl=fcntl.ioctl):
        self.extra, self.shaken = list(extra), True
        self.codes = {**KEYS, **{code: name for code, name in EXTRA.items() if name in self.extra}}
        self.places = PLAIN_AXES if plain else AXES
        self.fd, self.ioctl, self.effect = fd, ioctl, -1
        self.down, self.axes, self.span = set(), {}, {}
        ioctl(fd, GRAB, 1)
        self.refresh()

    def refresh(self):
        """Asks for the current position of everything."""
        for code, name in self.places.items():
            try:
                value, low, high = struct.unpack_from("@iii", self.ioctl(self.fd, GET_ABS + code, bytes(24)))
            except OSError:
                continue
            self.span[name] = (low, high)
            self.axes[name] = value
        try:
            held = self.ioctl(self.fd, GET_KEYS, bytes(96))
            self.down = {name for code, name in self.codes.items() if held[code // 8] >> code % 8 & 1}
        except OSError:
            self.down = set()

    def take(self, kind, code, value):
        """Returns True when a full update has arrived."""
        if kind == KEY and code in self.codes:
            (self.down.add if value else self.down.discard)(self.codes[code])
        elif kind == ABS and code in self.places:
            self.axes[self.places[code]] = value
        elif kind == SYN and code == 3:            # some updates were missed
            self.refresh()
        return kind == SYN

    def part(self, name, centred):
        low, high = self.span.get(name, (-1, 1) if centred else (0, 1))
        share = (self.axes.get(name, (low + high) / 2 if centred else low) - low) / ((high - low) or 1)
        return round(share * 2 - 1 if centred else share, 3)

    def state(self):
        down, lt, rt = set(self.down), self.part("lt", False), self.part("rt", False)
        for name, on in (("LT", lt > 0.1), ("RT", rt > 0.1), ("Left", self.axes.get("hx", 0) < 0), ("Right", self.axes.get("hx", 0) > 0),
                         ("Up", self.axes.get("hy", 0) < 0), ("Down", self.axes.get("hy", 0) > 0)):
            if on:
                down.add(name)
        return {"down": sorted(down), "left": [self.part("lx", True), self.part("ly", True)],
                "right": [self.part("rx", True), self.part("ry", True)], "lt": lt, "rt": rt,
                "extra": self.extra, "shaken": self.shaken}

    def rumble(self, strong, weak, ms=700):
        effect = bytearray(48)
        struct.pack_into("@HhHHHHH", effect, 0, 0x50, self.effect, 0, 0, 0, ms, 0)
        struct.pack_into("@HH", effect, 16, strong, weak)
        self.ioctl(self.fd, SET_EFFECT, effect)
        self.effect = struct.unpack_from("@h", effect, 2)[0]
        os.write(self.fd, EVENT.pack(0, 0, FORCE, self.effect, 1))


def run(pad, commands, say, gap=0.008):
    say(json.dumps(pad.state()))
    fresh, last = False, 0.0
    while True:
        wait = max(0, last + gap - time.monotonic()) if fresh else None
        ready = select.select([pad.fd, commands], [], [], wait)[0]
        if commands in ready:
            order = os.read(commands, 64)
            if not order:
                return
            for line in order.split():
                try:
                    pad.rumble(*{b"left": (0xFFFF, 0), b"right": (0, 0xFFFF)}[line])
                    pad.shaken = True
                except (KeyError, OSError):
                    pad.shaken = False
                fresh = True
        if pad.fd in ready:
            data = os.read(pad.fd, EVENT.size * 64)
            if not data:
                return
            for _, _, kind, code, value in EVENT.iter_unpack(data[:len(data) // EVENT.size * EVENT.size]):
                fresh = pad.take(kind, code, value) or fresh
        if fresh and time.monotonic() - last >= gap:
            say(json.dumps(pad.state()))
            fresh, last = False, time.monotonic()


def main():
    found = find()
    if not found:
        sys.exit("no controller")
    path, plain, extra = found
    try:
        fd = os.open(path, os.O_RDWR | os.O_NONBLOCK)
        pad = Pad(fd, plain, extra)
    except OSError as error:
        sys.exit(f"can't borrow it: {error}")
    try:
        run(pad, sys.stdin.fileno(), lambda line: print(line, flush=True))
    except (OSError, KeyboardInterrupt):
        pass                                        # unplugged, or the app has gone


if __name__ == "__main__":
    main()
