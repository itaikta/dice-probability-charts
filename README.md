# Dice Probability Charts

A single-page site that charts the probability distribution of polyhedral dice rolls (`XdY`).
Vibe coded with Claude Opus 5.5

## Features
- Enter dice as `XdY` (X dice, each with faces 1 to Y), e.g. `2d6`, `3d8`, `d20`.
- Press **+** (or Enter in an input) to add more sets; each is overlaid in its own distinct colour.
- Y axis shows probability (%), X axis shows each possible result.
- Line or bar view. Hover/tap for exact probabilities, including "at least" odds.
- Dark/light toggle that defaults to your system preference.
- The URL updates (e.g. `#2d6,3d6`) so comparisons can be shared or bookmarked.

## Deploying to GitHub Pages
1. Create a repository and add `index.html` (and optionally this README and `.nojekyll`) to the root.
2. In the repository go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
4. After a minute the site will be live at `https://<username>.github.io/<repository>/`.

No build step or external libraries are required.
