#!/bin/sh
# Opens whatever a spare key (F14 to F18) is set to. KDE runs this when the key is pressed.
# The choice is only ever read as text and passed on as one word, never run as a command.
case "$1" in F14|F15|F16|F17|F18) ;; *) exit 2 ;; esac
file="${XDG_CONFIG_HOME:-$HOME/.config}/8BitRedo/launch/$1"
[ -r "$file" ] || exit 1
{ IFS= read -r kind; IFS= read -r value; } < "$file"
case "$kind" in
  app) case "$value" in /*.desktop) exec gio launch "$value" ;; esac ;;
  folder) case "$value" in /*) exec xdg-open "$value" ;; esac ;;
  website) case "$value" in http://*|https://*) exec xdg-open "$value" ;; esac ;;
esac
exit 1
