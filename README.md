# md2pdf

Convert trusted Markdown files with Mermaid diagrams to PDF locally. From the
repository root, run [md-to-pdf.sh](scripts/md-to-pdf.sh) with an input file
and an optional output path. Omit the output path to save beside the source.
See the [quick start](scripts/readme.md) for a short guide.

```bash
cd ~/md2pdf
./scripts/md-to-pdf.sh ~/Downloads/architecture.md
./scripts/md-to-pdf.sh ~/Downloads/ragflow.md ~/Downloads/ragflow-auto.pdf
./scripts/md-to-pdf.sh ~/Downloads/patch.md ~/Downloads/patch-layout.pdf
./scripts/md-to-pdf.sh --no-split ~/Downloads/architecture.md ~/Downloads/overview.pdf
./scripts/md-to-pdf.sh --split-diagram 2 ~/Downloads/architecture.md ~/Downloads/architecture-readable.pdf
```

## Requirements

Use Bash, Node, Pandoc, Google Chrome and the npm installation of
`@mermaid-js/mermaid-cli` with its Puppeteer peer available to `mmdc`.
Keep the adjacent `.mjs` and `.css` files with the launcher. The tested Linux
versions are Node 20, Pandoc 3.1.3, Chrome 159 and Mermaid CLI 11.16.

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

Run `node --test tests/scripts/md-to-pdf.test.mjs` for isolated examples and
failure checks. These require local Chrome and Poppler's `pdfinfo`, `pdftotext`
and `pdftoppm`.
