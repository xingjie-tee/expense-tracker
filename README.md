# Mushy 🍄 Expense Tracker

A cute expense tracker for iPhone. English / 简体中文, MYR, works offline.
Expenses are saved only on your phone. There is no server or database.

## Try it on your PC

Double-click `index.html`. (Offline mode only works from a web address.)

## Put it online (GitHub Pages, free)

1. Sign in to github.com and create a **public** repository, e.g. `expense-tracker`.
2. **Add file → Upload files**. Drag in everything *inside* this folder, including `icons`. Commit.
3. **Settings → Pages → Deploy from a branch**. Pick `main` and `/ (root)`. Save.
4. After a few minutes it is at `https://YOURNAME.github.io/expense-tracker/`.

Never upload your backup or CSV files: the repository is public.

## Install on iPhone

1. Open the address in **Safari**.
2. **Share → Add to Home Screen** (Share may be inside the ⋯ menu). Keep **Open as Web App** on.
3. Open Mushy from the new icon once while online.
4. Test: turn on Airplane Mode, turn Wi-Fi off, and open it again.

Always use the Home Screen icon. A Safari tab can keep separate data.

## Update the app

Upload the changed files to the same repository, then open the app while online.
Your expenses stay, as long as the address stays the same.

## Back up

**Me → Backup** saves a file; choose **Save to Files**. **Me → Restore** adds it back.
Deleting the app icon can erase your expenses, so back up first.

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | Page and look |
| `app.js` | Screens, wording, saving |
| `logic.js` | Calculations, categories, backup and CSV format |
| `sw.js`, `manifest.json` | Offline mode and installing |
| `tests/` | Run `node --test` |
