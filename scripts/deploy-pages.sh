#!/bin/sh
# Publishes the demo dashboard (public/dash/yogabar) to GitHub Pages.
# Usage: scripts/deploy-pages.sh "Deploy: what changed"
set -eu
cd "$(dirname "$0")/.."
MSG=${1:?"Give a commit message"}
SRC=public/dash/yogabar
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
git clone -q --depth 1 -b gh-pages "$(git remote get-url origin)" "$OUT"
( cd "$OUT" && git rm -rq --ignore-unmatch . )
mkdir -p "$OUT/c/yogabar"
cp -R "$SRC/." "$OUT/c/yogabar/"
cp public/schbang_mark.png app/icon.svg app/favicon.ico "$OUT/"
touch "$OUT/.nojekyll"
for f in index 404; do
  printf '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Schbang Intel</title><meta http-equiv="refresh" content="0;url=/Schbang-Intel/c/yogabar/"><a href="/Schbang-Intel/c/yogabar/">Open the dashboard</a></html>\n' > "$OUT/$f.html"
done
cd "$OUT"
git add -A
git -c user.name="${GIT_AUTHOR_NAME:-farooq2805}" -c user.email="${GIT_AUTHOR_EMAIL:-farooq2805@users.noreply.github.com}" commit -q -m "$MSG"
git push -q origin gh-pages
git log --oneline -1
