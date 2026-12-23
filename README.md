# Dice Probability Charts

Dice Probability Charts is a browser-based tool for visualising and comparing the probability distributions of standard polyhedral dice rolls.

I vibe-coded this tool with various LLM's in order to help me make design decisions when writing RPGs. I hope it will be useful to you too. I am of course accepting PRs

Enter expressions such as `2d6`, `3d8`, or `d20`, and the site calculates the exact probability of every possible result. Multiple dice sets can be shown together, making it easy to compare their ranges, averages, and odds.

## Features

- **Exact XdY distributions:** Add an arbitrary number of dice and faces using the `XdY` format. An omitted count, as in `d20`, means one die.
- **Line and bar charts:** Switch between a line chart and a grouped bar chart.
- **Interactive results:** Hover or tap a result to see its exact probability and the probability of rolling that result or higher.
- **Distribution summaries:** Each input shows the minimum and maximum totals, mean, and standard deviation.
- **Multiple comparisons:** Add, remove, and compare up to 30 shareable dice sets in one view.
- **Shareable URLs:** Valid entries are stored in the URL hash, so copying the address preserves the comparison.
- **Light and dark themes:** The site follows the system theme and remembers an explicit theme choice.
- **Responsive layout:** The chart adapts to desktop and mobile screen sizes.

## How to use

1. Enter a dice expression in the input field.
2. Add another set with the `+` button or by pressing <kbd>Enter</kbd>.
3. Switch the chart between **Line** and **Bars** using the toolbar.
4. Hover over or tap the chart to inspect a result.
5. Copy the URL to share the current comparison.

Examples:

| Expression | Meaning |
| --- | --- |
| `d20` | One 20-sided die |
| `2d6` | The sum of two 6-sided dice |
| `3d8` | The sum of three 8-sided dice |

Each expression represents the sum of the dice. The site assumes that every face is equally likely and that all dice are independent.

## Calculation limits

The chart validates inputs before calculating them:

- Maximum of 500 dice per expression
- Maximum of 10,000 faces per die
- Maximum of 20,001 distinct possible results
- Maximum of 30 expressions loaded from the URL

Invalid expressions show a short validation message.

## Run locally

The project has no build step and no package dependencies.

Open `index.html` directly in a browser, or serve the repository with a local static server:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000/`.

## Deployment

This site can be deployed to any static web host. To publish it with GitHub Pages:

1. Push `index.html`, `assets/`, and `README.md` to the repository.
2. Open **Settings > Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose the `main` branch and `/ (root)`, then save.

The site will normally be available at `https://<username>.github.io/<repository>/` after GitHub Pages finishes the deployment.

## Project structure

- `index.html` - page structure and controls
- `assets/css/styles.css` - layout, themes, and responsive styling
- `assets/js/theme.js` - early theme selection to avoid a theme flash
- `assets/js/app.js` - parsing, probability calculations, chart rendering, and interactions
- `LICENSE` - MIT licence terms

## Browser storage

Theme and chart-style preferences are saved in local storage. The dice comparison itself is encoded in the URL hash rather than stored on a server.

## License

This project is licensed under the [MIT License](LICENSE).
