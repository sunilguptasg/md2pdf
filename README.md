# md2pdf

Convert trusted Markdown files with Mermaid diagrams to PDF locally. The
converter preserves dark themes and adds linked detail pages when flowchart
labels would print below 9 pt.

Dashed lines in the previews mark page breaks. Circled numbers show which
PDF page contains each section. Select either preview to enlarge it.

## Example of a multi-page flowchart

[Read the Markdown source](examples/long-flowchart.md) or
[open the six-page PDF](output/pdf/long-flowchart.pdf) for **The cloud whale’s
lantern run**, a fictional delivery route drawn as one Mermaid flowchart.

Page 2 shows the full route. Select **View details** to follow the enlarged
sections on pages 3–6. Try selecting **A1** at the bottom of page 3 to jump
to the matching arrow on page 4.

[![The lantern run splits at three horizontal lines into four stacked sections, one stop per page on pages 3–6.](examples/previews/long-flowchart.png)](examples/previews/long-flowchart.png)

## Example of a flowchart split across rows and columns

[Read the Markdown source](examples/ferry-map.md) or
[open the six-page PDF](output/pdf/ferry-map.pdf) for **The Button Isles ferry
map**. This fictional map shows 112 stops in one monochrome Mermaid flowchart.

Page 2 shows the full map. Pages 3–6 form a 2×2 grid. Start at **Stamp Pier**
on page 3 and select **1** to go across to page 4, **6** to go down to page 6,
then **10** to go back across to page 5.

[![The ferry map splits into a 2×2 grid with pages 3 and 4 across the top and pages 5 and 6 below.](examples/previews/ferry-map.png)](examples/previews/ferry-map.png)

## Requirements

On Linux, install Bash 4+, Node.js 20+ with npm 9+, Pandoc with sandbox
support and Google Chrome. Setup looks for `node`, `npm`, `pandoc` and
`google-chrome` on your `PATH`. Tests also use Poppler's `pdfinfo`, `pdftotext`
and `pdftoppm`. Liberation fonts help match the tested layout.

On Ubuntu or Linux Mint, the following commands install Git, Pandoc, Poppler
and the fonts.

```bash
sudo apt-get update
sudo apt-get install git pandoc poppler-utils fonts-liberation
```

Install [Node.js with npm](https://nodejs.org/en/download) and
[Google Chrome](https://www.google.com/chrome/) if needed. The tested versions
are Node.js 20.19.6, npm 11.7.0, Pandoc 3.1.3 and Chrome 159.

## Install

If you already have a checkout, skip the clone command.

```bash
git clone https://github.com/sunilguptasg/md2pdf.git ~/md2pdf
cd ~/md2pdf
./setup.sh
```

Setup checks the system tools, then uses `npm ci` to install the versions in
[package-lock.json](package-lock.json). It replaces this checkout's
`node_modules` directory and leaves global packages alone. It skips package
install scripts, including Puppeteer's browser download, because rendering
uses the installed Google Chrome. Setup needs access to npm or a populated
npm cache. Rerun it after pulling changes to the dependency files.

## Convert a document

After setup, run either example from the repository root. Each command
creates a PDF beside its Markdown source and leaves the linked PDFs in
`output/pdf/` untouched.

```bash
./scripts/md-to-pdf.sh examples/long-flowchart.md
./scripts/md-to-pdf.sh examples/ferry-map.md
```

Run the launcher from any directory. Omit the second path to save next to
the input file. For an explicit destination, choose an unused PDF filename
in an existing directory.

```bash
~/md2pdf/scripts/md-to-pdf.sh ~/Downloads/architecture.md
~/md2pdf/scripts/md-to-pdf.sh ~/Downloads/patch.md ~/Downloads/patch-layout.pdf
~/md2pdf/scripts/md-to-pdf.sh --no-split ~/Downloads/agents.md ~/Downloads/overview.pdf
~/md2pdf/scripts/md-to-pdf.sh --split-diagram 2 ~/Downloads/architecture.md ~/Downloads/detail.pdf
```

From the checkout, `npm run convert -- INPUT.md [OUTPUT.pdf]` runs the same
[launcher](scripts/md-to-pdf.sh). See the [quick start](scripts/readme.md)
for more examples.

## Conversion and diagram layout

- Use GitHub-flavored Markdown and fenced `mermaid` blocks. The PDF includes
  linked contents through heading level three, page numbers, tables and highlighted
  code. Wide diagrams use A4 landscape. Each diagram uses its own background,
  including Mermaid's dark theme and `themeVariables.background` in an init
  directive or Mermaid front matter. Choose contrasting colors for lines
  and labels when defining a custom theme.
- By default the converter estimates the smallest printed label in each
  diagram after fitting it to the page. At 9 pt or larger the overview is
  sufficient. Below 9 pt it keeps the overview and adds enlarged flowchart
  sections. It first tries landscape rows. For wider charts it also tries
  columns and combinations of both, using portrait or landscape A4 to fit
  each section. This can add pages and take longer for complex diagrams.
- Select **View details** to start. Select a label such as **A1** or **12**
  at an edge to follow the line to the matching label on another page. Each
  link works in both directions. **Overview** returns to the full chart.
  Layouts with up to 12 tiled sections also have numbered overview links.
- Automatic mode looks for gaps between nodes and labels. It favors keeping
  groups together, repeats group names in section headings when a group spans
  pages and may move a title within its box to expose an arrow. If the bounded
  layout search cannot place a chart or its continuation labels safely, the
  converter warns and keeps the overview. It does the same for unmeasurable
  labels and small print in unsupported diagram types. Invalid Mermaid syntax
  still stops conversion.
- Use `--no-split` to keep every diagram on one page. Use `--split-diagram N`
  to split only the Nth Mermaid block, counting from 1. This manual mode
  uses landscape rows and keeps groups whole. It stops before publication
  if the selected chart cannot be split safely or already fits a landscape
  page at 9 pt.
- Rendering runs locally with offline browser tabs. Use relative PNG, JPEG,
  GIF, WebP or SVG images within the source directory tree. Missing and remote
  images fail conversion. Raw HTML is disabled. Links to other local documents
  become plain text.
- Choose a new filename in an existing writable directory that supports hard
  links. The converter publishes the finished file with owner-only permissions.
  Concurrent runs cannot replace each other's output. After cancellation or
  an error, correct any reported problem and rerun with an unused path.

## Tests

From the checkout, run `npm test`. The tests use temporary Markdown files,
headless Chrome and Poppler to check the PDFs. They leave your documents alone.

## Troubleshooting

- **Missing tool or old Node.js version** — Check `node --version`,
  `npm --version`, `pandoc --version` and `google-chrome --version` in the
  same terminal, then rerun `./setup.sh`.
- **Missing Mermaid CLI or different output on another machine** — Rerun
  `./setup.sh`. The launcher prefers `node_modules/.bin/mmdc` and falls back
  to a global `mmdc` for older installations. Use `npm ls --depth=0` to
  check the local versions in [package.json](package.json).
- **Existing output** — Pick a new filename. The converter never replaces
  an existing PDF.
