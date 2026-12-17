# 🧮 Printing Material Calculator

_Kalkulator Konsumsi Bahan Printing_

[![CI](https://github.com/liamsdev/printing-material-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/liamsdev/printing-material-calculator/actions/workflows/ci.yml)
![No dependencies](https://img.shields.io/badge/dependencies-0-0f6b5c)
![License: MIT](https://img.shields.io/badge/license-MIT-0f6b5c)

A web calculator for **PPIC (Production Planning & Inventory Control)** in print production.
Enter the roll size and the print size, and it tells you how many pieces you get **per metre** and **per roll**,
which **print orientation** wastes the least material, and how much material an **order** needs.

**Live demo:** https://liamsdev.github.io/printing-material-calculator/

> 🇮🇩 Kalkulator untuk menghitung konsumsi bahan printing: berapa pcs per meter dan per roll, arah cetak paling hemat,
> dan kebutuhan bahan (meter & roll) untuk sebuah order. Antarmuka berbahasa Indonesia dan dilengkapi panduan cara pakai.

![Screenshot (light)](docs/screenshot-light.png)

<details>
<summary>Dark mode</summary>

![Screenshot (dark)](docs/screenshot-dark.png)

</details>

---

## Why

In print production, planners work out by hand how many pieces fit across a roll, how many rows fit in a metre,
and how many rolls to order. If the print is laid out in the wrong direction, a lot of material is wasted.
This tool does the calculation as you type, compares both orientations side by side, and draws the layout so the answer is easy to check.

## Features

- **Live calculation**: pieces per metre, pieces per roll, pieces across, and material efficiency.
- **Best orientation**: compares *Normal* vs *Rotated 90°* and picks the one that gives more pieces per roll, or you can force one.
- **Margins and cutting gaps**: unprintable edges and gaps between prints are included in the calculation.
- **Order planning**: metres and rolls needed for an order, with an optional reject allowance (%).
- **Layout diagram**: an SVG drawing of 1 m of material, with cut-off rows and leftover width marked.
- **Share and export**: copy a text summary, copy a link that restores every input, or print / save as PDF.
- **Built-in user guide**, input validation, light and dark themes, responsive layout, keyboard and screen-reader friendly.
- **No build step, no dependencies**: plain HTML, CSS and JavaScript. It even works by opening `index.html` from disk.

## How the calculation works

All sizes are in cm, and roll length is in m.

| Quantity | Formula |
|---|---|
| Usable width | `W − 2 × margin` |
| Pieces across | `floor((usable + gap) / (a + gap))`, where `a` is the print side across the roll |
| Row pitch | `b + gap`, where `b` is the print side along the roll |
| Rows per metre (average) | `100 / pitch` |
| Pieces per metre | `across × rows per metre` |
| Rows per roll | `floor((L × 100 + gap) / pitch)` |
| Pieces per roll | `across × rows per roll` |
| Efficiency | `pieces per roll × a × b / (W × L × 100)` |
| Material for an order | `qty × (1 + reject%) / pieces per metre` |

The `+ gap` in the numerators is there because a gap is only needed *between* prints, not after the last one.
A small epsilon guards against floating-point errors (for example, `30 / 0.1 = 299.999…`).

**Example:** a 150 cm × 50 m roll with a 20 × 10 cm print.
Normal gives 7 across × 10 rows/m = 70 pcs/m. Rotated gives 15 across × 5 rows/m = **75 pcs/m** (3,750 pcs per roll, 100% efficiency).

## Project structure

```
├── index.html            # markup + user guide
├── assets/
│   ├── css/style.css     # design tokens, light/dark themes, print styles
│   ├── js/calc.js        # pure calculation logic (browser + Node)
│   ├── js/app.js         # UI: rendering, diagram, share link, theme
│   └── favicon.svg
├── tests/calc.test.js    # unit tests (node:test)
└── .github/workflows/ci.yml
```

The calculation logic in `calc.js` does not touch the DOM, so the same file runs in the browser and is unit-tested in Node.

## Running locally

Open `index.html` in a browser. To serve it over HTTP instead:

```bash
npx serve .
# or
python -m http.server 8000
```

## Tests

Requires Node.js 18 or newer. No packages to install.

```bash
npm test
```

The tests cover both orientations, ties, gaps, margins, floating-point edge cases, invalid input and order requirements.
They run on every push through GitHub Actions.

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**, set **Source** to *Deploy from a branch*, and choose `main` / `/ (root)`.
3. The site is published at `https://liamsdev.github.io/printing-material-calculator/`.

## Background

Built during an internship in the PPIC department of a manufacturing company, to replace manual
material-consumption calculations for print orders.

## License

[MIT](LICENSE)

---

<sub>Built by [William Luvianus](https://liamsdev.github.io) · Informatics @ Universitas Atma Jaya Yogyakarta</sub>
