---
name: map-of-decolonization
description: Work on the Map of Decolonization site (d3 map, Act I formal independence 1763–present, Act II trade dependence 1960–2025) — the author's rules, how to run and test it, and how to publish it to map.protofield.org and GitHub. Use for any change, test run, deploy or release of this project, and as a template for shipping a similar static student site.
---

# Map of Decolonization

An interactive map in two acts, built as a final project. The student is the author: all research,
data and written content are theirs. AI helps only with the front end (design, layout, animation).

- Live site: https://map.protofield.org (Cloudflare Pages project `map-of-decolonization`)
- Repo: https://github.com/CreeperThomas/map-of-decolonization (public; default branch is the final one)
- Handoff notes: `HANDOFF.md`; interface review and AI-chosen wording: `documentation/UI_REVIEW_*.md`

## The author's rules (never break)

1. **Author text is verbatim.** Card text, citations, data notes: paste exactly what the author wrote.
   Do not fix spelling, grammar or punctuation on your own. Point issues out and change them only
   after the author says so ("改吧"). Record each approved fix in the file's `_note`.
2. **PDF page numbers in citations are intended.** Never flag them.
3. **Interface wording that AI writes** (buttons, hints, small headings) is listed in the UI review
   doc for the author to approve. Do not add new AI wording to the AI declaration unless asked.
4. **Never commit `Reading/`** (copyrighted course readings) or `MapRefer/` (large source data).
5. **Commit only when asked; never merge into `main` without the author's say-so.**
6. Phone layout is frozen unless the author asks. iPad portrait has its own layout (`.is-portrait`).

## Layout of the code

All site code lives in `Code/`:

- `proto.html`: entry page. `shared/core.js` (`MapApp`, timeline, markers, cards, guided mode),
  `historical-map.js` (Act I map, key, power spotlight), `story.js` / `act2.js` (story modes),
  `credits.js` (Sources & Credits dialog), `story-index.js` (Story cards list),
  `themes/plate/` (Atlas Plate theme: `theme.js`, `theme.css`; `--ui` screen scale is CSS zoom).
- `data/`: `act1-frames.json`, `act1-story.json`, `act2-trade.json`, `act2-story.json`, `credits.json`.
- URL switches: `?year=`, `?act=2`, `?region=`, `?guided=0|1`, `?story=0`, `?intro=0`.
  Guided mode (story first, timeline locked) returns on every fresh load; there is no persistence.

## Run and test

```bash
python3 Code/tools/serve.py 5173      # from the project root; leave it running
```

From `Code/`, each suite is a Playwright script (Chrome channel) against 127.0.0.1:5173:

```bash
for t in historical-map act2 story story-robust flow act1-frames; do node tests/$t.mjs > /tmp/$t.log 2>&1; echo "$t exit $?"; done
```

- `act1-frames` and `story-robust` take ~10 minutes each; run them in the background.
- All six must exit 0 before a deploy. Read the log for `✗` lines when one fails.
- When behaviour changes on purpose, update the test's expectation and say why in a comment.
- Check iPad sizes by screenshot with touch on: 820×1180, 1024×1366 (portrait), 1180×820, 1133×744.

## Publish the site (Cloudflare Pages)

```bash
cd Code
sh tools/build-public.sh   # builds Code/dist: no Lab/dev tools, window.MOD_PUBLIC = true
WRANGLER_HIDE_BANNER=true npx -y wrangler@latest pages deploy dist --project-name map-of-decolonization --branch main --commit-dirty=true
```

- `Code/dist/` is git-ignored. Do not pass `--force` (only needed once, to create the project).
- Verify the live copy, not your cache: `curl -s "https://map.protofield.org/<file>?v=$(date +%s)" | grep <new text>`.
  If local DNS is stale, add `--resolve map.protofield.org:443:<ip from nslookup ... 1.1.1.1>`.
- Pages strips `.html` (`/proto.html` → 308 → `/proto`, query kept).

### First-time setup notes (for a new site)

- Wrangler login: `npx wrangler login` (browser OAuth). Never print the token.
- New Pages projects may try to delegate to Workers and need a workers.dev subdomain;
  `wrangler pages project create <name> --production-branch main` then deploy, `--force` once if refused.
- Custom subdomain: attach it in Pages (dashboard or API), then add DNS
  `CNAME map → <project>.pages.dev` (proxied) in the zone. The wrangler token cannot write DNS,
  so the owner adds the record by hand. A subdomain works on any domain you own; nothing extra to buy.
- If wrangler leaves `wrangler.jsonc`, `.assetsignore` or adds itself to `package.json`, remove them.

## Publish the repo (GitHub)

- Before making anything public, scan the whole history, not only the working tree:
  `git log --all --pretty=format: --name-only | sort -u` for readings, PDFs, keys, `.env`;
  `git grep -i -E "<email>|token|secret" $(git rev-list --all)`. Keep big review screenshots out.
- `gh` stores its token in the macOS keychain. A sandboxed agent shell cannot read it and reports
  "token is invalid" even when the user is logged in. Have the user run gh/git push in their own
  terminal. If `gh auth login` says "already logged in" with a dead token:
  `gh auth logout -h github.com -u <user>` then `gh auth login -h github.com -p https -w`.
- Create and push in one line (user's terminal):
  `gh repo create <name> --public --source . --remote origin --homepage <site> && git push -u origin <branches> && gh repo edit --default-branch <final-branch>`.
- Check from outside: `curl -s https://api.github.com/repos/<user>/<name>` → `"private": false`.

## Working style with the author

- Reply in Chinese, short. Say what changed, what was tested, what is not verified.
- Show screenshots when the change is visual; the author checks by eye.
- Ask only when the choice is the author's (their text, their data, going public).
