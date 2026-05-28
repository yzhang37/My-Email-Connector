#!/bin/sh
set -eu

DOMAIN="com.apple.speech.voice.prefs"
KEY="SystemTTSLanguage"
LANGUAGE="${AGENTSPEAK_LANGUAGE:-auto}"
RATE="${AGENTSPEAK_RATE:-135}"

usage() {
  echo "Usage: AGENTSPEAK.SH [--language auto|cmn|en|system] [--rate RATE] TEXT..."
  echo "       AGENTSPEAK.SH [--language auto|cmn|en|system] [--rate RATE] < report.txt"
}

restore_language() {
  /usr/bin/defaults delete "$DOMAIN" "$KEY" >/dev/null 2>&1 || true
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --language)
      LANGUAGE="${2:-}"
      [ -n "$LANGUAGE" ] || { echo "missing --language value" >&2; exit 2; }
      shift 2
      ;;
    --rate)
      RATE="${2:-}"
      [ -n "$RATE" ] || { echo "missing --rate value" >&2; exit 2; }
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    --)
      shift
      break
      ;;
    -*)
      echo "unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
    *)
      break
      ;;
  esac
done

if [ "$#" -gt 0 ]; then
  TEXT="$*"
elif [ -t 0 ]; then
  echo "provide text as arguments or stdin" >&2
  exit 2
else
  TEXT="$(cat)"
fi

[ -n "$TEXT" ] || { echo "empty text" >&2; exit 2; }

if [ "$LANGUAGE" = "auto" ]; then
  if printf '%s' "$TEXT" | /usr/bin/grep -q '[一-龥]'; then
    LANGUAGE="cmn"
  else
    LANGUAGE="en"
  fi
fi

trap restore_language EXIT HUP INT TERM

case "$LANGUAGE" in
  cmn|en)
    /usr/bin/defaults write "$DOMAIN" "$KEY" -string "$LANGUAGE"
    ;;
  system)
    restore_language
    ;;
  *)
    echo "unsupported language: $LANGUAGE" >&2
    exit 2
    ;;
esac

/usr/bin/say -r "$RATE" "$TEXT"
