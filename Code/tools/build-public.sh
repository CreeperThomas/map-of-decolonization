#!/bin/sh
# Build the public site (Cloudflare Pages, map.protofield.org) into Code/dist.
# Only what the map loads: no tests, tools, node_modules, review files or course readings.
# The public copy sets window.MOD_PUBLIC (no Lab) and its index.html just opens the map
# (no ?dev=1 design hub).
# usage (from the project root):  sh Code/tools/build-public.sh
set -eu
CODE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$CODE/dist"
rm -rf "$OUT"
mkdir -p "$OUT/vendor" "$OUT/data"
cp -R "$CODE/shared" "$CODE/themes" "$OUT/"
cp "$CODE/vendor/d3.min.js" "$CODE/vendor/topojson-client.min.js" "$OUT/vendor/"
cp -R "$CODE/vendor/fonts" "$OUT/vendor/"
(cd "$CODE/data" && find . -type f ! -path './act1/review/*' ! -name '*.md' | while read -r f; do
  mkdir -p "$OUT/data/$(dirname "$f")"; cp "$f" "$OUT/data/$f"; done)
# proto.html with the public switch before the app boots.
sed 's#<script type="module">#<script>window.MOD_PUBLIC = true;</script>\
  <script type="module">#' "$CODE/proto.html" > "$OUT/proto.html"
cat > "$OUT/index.html" <<'HTML'
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Map of Decolonization</title>
  <link rel="icon" href="data:,">
  <script>location.replace('proto.html' + location.search + location.hash);</script>
</head>
<body><p><a href="proto.html">Open the Map of Decolonization</a></p></body>
</html>
HTML
# Revalidate code and data on every load (an update never mixes old and new files);
# fonts never change.
cat > "$OUT/_headers" <<'TXT'
/*
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/vendor/fonts/*
  Cache-Control: public, max-age=604800
TXT
echo "built $OUT ($(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l | tr -d ' ') files)"
