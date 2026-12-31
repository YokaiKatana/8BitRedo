#!/bin/sh
# 8BitRedo: one-off Linux setup.
#
# Lets the person sitting at this computer change 8BitDo settings from a browser or
# app without sudo. It adds one small file and nothing else.
#
#   sh 8bitredo-setup.sh            set up
#   sh 8bitredo-setup.sh --remove   undo
set -eu
target=/etc/udev/rules.d/70-8bitredo.rules

if [ "${1:-}" = "--remove" ]; then
    sudo rm -f "$target"
    sudo udevadm control --reload
    echo "Removed. Unplug your 8BitDo devices and plug them back in to finish."
    exit 0
fi

echo "8BitRedo needs your password to add $target"
sudo tee "$target" > /dev/null <<'RULES'
# Installed by 8BitRedo. Lets the person at this computer change 8BitDo settings without sudo.
# Retro Mechanical Keyboard by cable: settings connection only (interface 02), not typing.
SUBSYSTEM=="hidraw", ATTRS{bInterfaceNumber}=="02", ENV{EIGHTBITREDO_IF}="1"
SUBSYSTEM=="hidraw", ENV{EIGHTBITREDO_IF}=="1", ATTRS{idVendor}=="2dc8", ATTRS{idProduct}=="5200", TAG+="uaccess"
# Ultimate 2 Wireless controller and its receiver.
SUBSYSTEM=="hidraw", ATTRS{idVendor}=="2dc8", ATTRS{idProduct}=="310b", TAG+="uaccess"
SUBSYSTEM=="hidraw", ATTRS{idVendor}=="2dc8", ATTRS{idProduct}=="6012", TAG+="uaccess"
SUBSYSTEM=="hidraw", ATTRS{idVendor}=="2dc8", ATTRS{idProduct}=="6013", TAG+="uaccess"
RULES
sudo chmod 644 "$target"
sudo udevadm control --reload
sudo udevadm trigger --subsystem-match=hidraw --action=change
echo "All set. If your device still won't connect, unplug it and plug it back in."
