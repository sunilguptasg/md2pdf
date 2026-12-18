#!/usr/bin/env bash
set -euo pipefail

fail() {
    printf 'Setup failed: %s\n' "$1" >&2
    exit 1
}

if (( $# )); then
    echo "Usage: $0"
    echo "Check system tools and install the locked dependencies in this checkout."
    if [[ $# == 1 && ( $1 == --help || $1 == -h ) ]]; then exit 0; fi
    exit 2
fi

(( BASH_VERSINFO[0] >= 4 )) || fail "Bash 4 or newer is required."
CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
[[ -f package.json && -f package-lock.json ]] || fail "Run setup from a complete md2pdf checkout."

# Check prerequisites before npm ci replaces this checkout's node_modules.
missing=()
for tool in node npm pandoc google-chrome; do
    command -v "$tool" >/dev/null || missing+=("$tool")
done
if (( ${#missing[@]} )); then
    fail "Missing from PATH: ${missing[*]}. See Requirements in README.md."
fi
node_major=$(node -p 'process.versions.node.split(".")[0]')
(( node_major >= 20 )) || fail "Node.js 20 or newer is required."
npm_version=$(npm --version)
(( ${npm_version%%.*} >= 9 )) || fail "npm 9 or newer is required."
pandoc --sandbox --quiet --from=gfm-raw_html --to=html5 --highlight-style=pygments \
    </dev/null >/dev/null || fail "Pandoc cannot use the converter's required options."
google-chrome --version >/dev/null || fail "Cannot run google-chrome."

# The renderer supplies its own executablePath. Skip Puppeteer's browser installer.
npm ci --ignore-scripts --no-fund --no-audit
[[ -x node_modules/.bin/mmdc ]] || fail "Mermaid CLI is missing. Check npm's bin-links setting."
npm ls --depth=0

for tool in pdfinfo pdftotext pdftoppm; do
    if ! command -v "$tool" >/dev/null; then
        echo "Tests require Poppler utilities (pdfinfo, pdftotext and pdftoppm)." >&2
        break
    fi
done
echo "Setup complete. Run ./scripts/md-to-pdf.sh INPUT.md [OUTPUT.pdf] from the repository root."
