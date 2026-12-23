# Dice Probability Charts

Dice Probability Charts is a browser-based tool for visualising and comparing the probability distributions of standard polyhedral dice rolls.

I vibe-coded this tool with various LLM's in order to help me make design decisions when writing RPGs. I hope it will be useful to you too. I am of course accepting PRs

Enter expressions such as `2d6`, `3d8`, `d20`, or formulas such as `3d6-1`, `2d8/2`, and `d6+d8`, and the site calculates the exact probability of every possible result. Multiple dice sets can be shown together, making it easy to compare their ranges, averages, and odds.

## Features

- **Exact XdY and formula distributions:** Combine dice and whole-number constants with `+`, `-`, `*`, and `/`. An omitted count, as in `d20`, means one die. Division uses integer division (rounding down toward negative infinity).
- **Line and bar charts:** Switch between a line chart and a grouped bar chart.
- **Interactive results:** Hover or tap a result to see its exact probability and the probability of rolling that result or higher.
- **Dice icons:** Each input shows an icon for every type of die it uses, with a count badge when more than one is rolled. For example, `3d6-d8` shows a d6 marked ×3 and a single d8. Standard dice (d4, d6, d8, d10, d12, d20, d100) have their own shapes; other sizes are shown as a numbered circle.
- **Distribution summaries:** Each input shows the minimum and maximum totals, mean, and standard deviation.
- **Multiple comparisons:** Add, remove, hide, reorder, and compare up to 30 dice sets. Hidden sets stay in the sidebar and can be shown again.
- **Series colours:** Choose a preset colour beneath the custom picker in the colour dialog, or use the picker to select a custom colour.
- **Shareable URLs:** Valid entries are stored in the URL hash, so copying the address preserves the comparison.
- **Light and dark themes:** The site follows the system theme and remembers an explicit theme choice.
- **Responsive layout:** The chart adapts to desktop and mobile screen sizes.

## How to use

1. Enter a dice expression in the input field.
2. Add another set with the `+` button or by pressing <kbd>Enter</kbd>.
3. Use **Hide** to temporarily remove a set from the chart without deleting it; use **Show** to restore it.
4. Drag a set by its reorder handle, or focus the handle and use the arrow keys to change its position.
5. Click the colour circle beside an expression, then choose a preset below the custom picker or use the picker itself.
6. Switch the chart between **Line** and **Bars** using the toolbar.
7. Hover over or tap the chart to inspect a result.
8. Copy the URL to share the current comparison.

Examples:

| Expression | Meaning |
| --- | --- |
| `d20` | One 20-sided die |
| `2d6` | The sum of two 6-sided dice |
| `3d8` | The sum of three 8-sided dice |
| `3d6-1` | Three 6-sided dice, minus 1 |
| `2d8/2` | The sum of two 8-sided dice, divided and rounded down |
| `d6+d8` | The sum of one 6-sided die and one 8-sided die |

Each expression represents the sum of the dice. The site assumes that every face is equally likely and that all dice are independent.

## Calculation limits

The chart validates inputs before calculating them:

- Maximum of 500 dice per expression
- Maximum of 10,000 faces per die
- Maximum of 20,001 distinct possible results
- Maximum of 30 expressions loaded from the URL

Invalid expressions show a short validation message.

## Browser storage

Theme and chart-style preferences are saved in local storage. The dice comparison itself is encoded in the URL hash rather than stored on a server.

## License

This project is licensed under the [MIT License](LICENSE).
