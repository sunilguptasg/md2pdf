# Convert Markdown with Mermaid to PDF

From the repository root, follow the [installation guide](../README.md#install)
and run `./setup.sh` once. Then run [md-to-pdf.sh](md-to-pdf.sh) on trusted Markdown.

```bash
./scripts/md-to-pdf.sh ~/Downloads/architecture.md
./scripts/md-to-pdf.sh ~/Downloads/patch.md ~/Downloads/patch-print.pdf
```

The first command saves `architecture.pdf` beside the Markdown file. The second
chooses a destination. Use an existing directory and a new filename. The script
never overwrites a PDF.

The converter preserves Mermaid backgrounds, including dark themes. If a
flowchart's labels would print below **9 pt**, it keeps the overview and adds
linked A4 pages across rows or columns as needed. Select **View details**, then
follow matching labels across pages. If no safe split fits, the script warns
and keeps the overview.

## Optional controls

```bash
./scripts/md-to-pdf.sh --no-split ~/Downloads/agents.md ~/Downloads/agents-overview.pdf
./scripts/md-to-pdf.sh --split-diagram 2 ~/Downloads/architecture.md ~/Downloads/detail.pdf
./scripts/md-to-pdf.sh --help
```

`--no-split` keeps only overviews. `--split-diagram 2` selects the second Mermaid
block and splits it into landscape rows, keeping groups whole.

Run `npm test` from the checkout to verify the installation with Chrome and Poppler.
