#!/usr/bin/env python3
"""Builds the Debian/Ubuntu installer. Needs Python 3 and dpkg-deb, nothing else.

    python3 desktop/build_deb.py

Downloads Electron once (about 120 MB), checks it against its published checksums,
and writes dist/8bitredo_VERSION_amd64.deb.
"""
import hashlib, json, os, shutil, stat, subprocess, sys, tempfile, urllib.request, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
INFO = json.loads((HERE / "package.json").read_text())
VERSION, ELECTRON = INFO["version"].replace("-", "~"), INFO["electron"]
BASE = f"https://github.com/electron/electron/releases/download/v{ELECTRON}/"
ZIP = f"electron-v{ELECTRON}-linux-x64.zip"
APP_FILES = ["package.json", "main.js", "preload.js", "linux.js", "shortcuts.js", "borrow.js", "padgrab.py", "firmware.js", "version.js", "launch.js", "launch.sh"]

CONTROL = f"""Package: 8bitredo
Version: {VERSION}
Architecture: amd64
Maintainer: The 8BitRedo community <noreply@localhost>
Section: utils
Priority: optional
Depends: libgtk-3-0t64 | libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0t64 | libatspi2.0-0, libuuid1, libasound2t64 | libasound2, libgbm1, udev
Recommends: python3, dbus-bin, libglib2.0-bin, fonts-noto-cjk
Installed-Size: @SIZE@
Description: Customise 8BitDo keyboards and controllers
 Change what the keys, buttons and plug-in Super Buttons do on supported 8BitDo
 devices, with profiles, macros and backups. Works without internet.
 A community project, not made or endorsed by 8BitDo.
"""
DESKTOP = """[Desktop Entry]
Type=Application
Name=8BitRedo
GenericName=8BitDo settings
Comment=Customise 8BitDo keyboards and controllers
Exec=/opt/8BitRedo/8bitredo %U
Icon=8bitredo
Terminal=false
Categories=Settings;HardwareSettings;
Keywords=8bitdo;keyboard;controller;gamepad;macro;
StartupWMClass=8bitredo
"""
POSTINST = """#!/bin/sh
set -e
if [ "$1" = configure ] && command -v udevadm >/dev/null && [ -d /run/udev ]; then
    udevadm control --reload || true
    udevadm trigger --subsystem-match=hidraw --action=change || true
fi
"""
POSTRM = """#!/bin/sh
set -e
if command -v udevadm >/dev/null && [ -d /run/udev ]; then udevadm control --reload || true; fi
"""


def get(name: str, folder: Path) -> Path:
    path = folder / name
    if not path.exists():
        print("Downloading", name)
        part = path.with_suffix(".part")
        with urllib.request.urlopen(BASE + name, timeout=120) as reply, open(part, "wb") as out:
            shutil.copyfileobj(reply, out)
        part.rename(path)
    return path


def main() -> None:
    if not shutil.which("dpkg-deb"):
        sys.exit("This needs dpkg-deb, so run it on Debian or Ubuntu.")
    cache = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "8bitredo-build" / ELECTRON
    cache.mkdir(parents=True, exist_ok=True)
    sums = dict(reversed(line.split(maxsplit=1)) for line in get("SHASUMS256.txt", cache).read_text().splitlines())
    archive = get(ZIP, cache)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != sums["*" + ZIP]:
        archive.unlink()
        sys.exit("The download didn't match its published checksum, so I deleted it. Try again.")

    with tempfile.TemporaryDirectory() as temp:
        top = Path(temp) / "deb"
        opt = top / "opt/8BitRedo"
        opt.mkdir(parents=True)
        with zipfile.ZipFile(archive) as z:
            z.extractall(opt)
            for item in z.infolist():                     # zipfile drops permissions
                mode = item.external_attr >> 16
                if mode and not item.is_dir():
                    (opt / item.filename).chmod(0o755 if mode & 0o100 else 0o644)
        (opt / "electron").rename(opt / "8bitredo")
        (opt / "resources/default_app.asar").unlink()
        code = opt / "resources/app"
        shutil.copytree(ROOT / "web", code / "web", ignore=shutil.ignore_patterns("tests", "package.json", "node_modules"))
        for name in APP_FILES:
            shutil.copy(HERE / name, code / name)
        rule = ROOT / "packaging/linux/70-8bitredo.rules"
        shutil.copy(rule, code / rule.name)
        for source, target in ((rule, "usr/lib/udev/rules.d/70-8bitredo.rules"),
                               (ROOT / "LICENSE", "usr/share/doc/8bitredo/copyright"), (ROOT / "CREDITS.md", "usr/share/doc/8bitredo/CREDITS.md"),
                               (ROOT / "web/icons/icon-512.png", "usr/share/icons/hicolor/512x512/apps/8bitredo.png")):
            (top / target).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(source, top / target)
        (top / "usr/share/applications").mkdir(parents=True)
        (top / "usr/share/applications/8bitredo.desktop").write_text(DESKTOP)
        (top / "usr/bin").mkdir()
        (top / "usr/bin/8bitredo").symlink_to("/opt/8BitRedo/8bitredo")
        for path in [top, *top.rglob("*")]:
            if path.is_symlink():
                continue
            if path.is_dir():
                path.chmod(0o755)
            elif opt not in path.parents or code in path.parents:
                path.chmod(0o644)
        (opt / "chrome-sandbox").chmod(0o4755)            # Chromium's own sandbox helper
        size = sum(p.stat().st_size for p in top.rglob("*") if p.is_file() and not p.is_symlink()) // 1024
        meta = top / "DEBIAN"
        meta.mkdir(mode=0o755)
        (meta / "control").write_text(CONTROL.replace("@SIZE@", str(size)))
        for name, text in (("postinst", POSTINST), ("postrm", POSTRM)):
            (meta / name).write_text(text)
            (meta / name).chmod(0o755)
        dist = ROOT / "dist"
        dist.mkdir(exist_ok=True)
        out = Path(temp) / f"8bitredo_{INFO['version']}_amd64.deb"          # no ~ here, as GitHub renames it
        subprocess.run(["dpkg-deb", "--root-owner-group", "-Zxz", "--build", str(top), str(out)], check=True, stdout=subprocess.DEVNULL)
        final = dist / out.name
        with open(out, "rb") as a, open(final, "wb") as b:
            shutil.copyfileobj(a, b)
        (dist / "SHA256SUMS").write_text(f"{hashlib.sha256(final.read_bytes()).hexdigest()}  {final.name}\n")
        print(f"Built {final} ({final.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
