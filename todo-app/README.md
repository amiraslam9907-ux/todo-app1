# Things To Do (PWA)

Personal to-do app that installs on iPhone via Safari. No build step, no server, no cost.

## Put it online (GitHub Pages)
1. Create a **public** repo on github.com, e.g. `todo-app`.
2. Upload all files in this folder (keep the `icons/` folder).
3. Repo **Settings → Pages → Deploy from a branch → main / (root) → Save**.
4. After ~1 min it's live at `https://<username>.github.io/todo-app/`.

## Install on iPhone
Open the link in **Safari** → **Share** → **Add to Home Screen**.

## Releasing a change
1. Edit the files.
2. Bump `VERSION` in **both** `sw.js` and `app.js` (e.g. 1.0.0 → 1.0.1).
3. Upload/push. Next time you open the app you'll see "New version available → Update".

Your tasks live on the phone (localStorage) and survive updates. Use **Review → Export backup** occasionally.

## Quick-add syntax
`call landlord 15m @low tomorrow` → energy `@low/@med/@high`, time `15m/1h`, date `today/tomorrow` (also `heute/morgen`).
