#!/bin/sh
set -eu
cd "$(dirname "$0")"
SKILL="${SKILL:-$HOME/.codex/skills/motion-showreel}"
# A smaller copy for messaging. Keep the master's AAC stream intact.
mkdir -p qa
for num in 1 2; do
  if [ "$num" = 1 ]; then
    set -- -an -f null /dev/null
  else
    set -- -c:a copy -movflags +faststart out/share-720p.mp4
  fi
  ffmpeg -v error -y -i out/final.mp4 -vf 'scale=1280:720:flags=lanczos' \
    -c:v libx264 -preset slow -b:v 3400k -maxrate 6400k -bufsize 9600k \
    -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -pass "$num" -passlogfile qa/share-encode "$@"
done
node "$SKILL/scripts/inspect.mjs" qa out/share-720p.mp4 --out qa/share \
  --expect-size 1280x720 --expect-fps 30 --expect-duration 36 --audio required
