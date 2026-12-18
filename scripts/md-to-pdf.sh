#!/usr/bin/env bash
set -euo pipefail

usage() {
    echo "Usage: $0 [--no-split | --split-diagram N] INPUT.md [OUTPUT.pdf]"
    echo "Preserve Mermaid backgrounds. Below 9 pt, add linked A4 flowchart details across rows and columns."
    echo "--no-split keeps overviews only. --split-diagram N selects only flowchart N (from 1)."
    echo "Default: PDF beside the Markdown file. Existing files are never replaced."
}

if [[ ${1:-} == --help || ${1:-} == -h ]]; then
    usage
    exit 0
fi
split=auto
if [[ ${1:-} == --no-split ]]; then
    split=0
    shift
elif [[ ${1:-} == --split-diagram ]]; then
    if [[ ! ${2:-} =~ ^[1-9][0-9]*$ ]]; then
        echo "--split-diagram needs a positive diagram number." >&2
        exit 2
    fi
    split=$2
    shift 2
fi
if (( $# < 1 || $# > 2 )) || [[ $1 == --* ]]; then
    usage >&2
    exit 2
fi
input=$1
output=${2-"${input%.*}.pdf"}
if [[ ! ${input,,} =~ \.(md|markdown)$ || ! -f $input || ! -r $input || ! -s $input ]]; then
    echo "Expected a readable, nonempty Markdown file." >&2
    exit 2
fi
if [[ ${output,,} != *.pdf || -e $output || -L $output || ! -d $(dirname -- "$output") ]]; then
    echo "Choose an unused .pdf path in an existing directory." >&2
    exit 2
fi
for tool in node pandoc google-chrome; do
    if ! command -v "$tool" >/dev/null; then
        echo "Required command missing from PATH: $tool" >&2
        exit 1
    fi
done

# Prefer this checkout's locked dependencies, even when called from another directory.
script_dir=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
cli="$script_dir/../node_modules/.bin/mmdc"
if [[ ! -x $cli ]] && ! cli=$(command -v mmdc); then
    echo "Mermaid CLI is missing. Run $script_dir/../setup.sh first." >&2
    exit 1
fi

umask 077
exec node "$script_dir/md-to-pdf.mjs" "$cli" "$(command -v google-chrome)" "$input" "$output" "$split"
