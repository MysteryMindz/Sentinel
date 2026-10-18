#!/usr/bin/env bash
# Inspects files only. Deliberately does not execute an unreviewed export.
set -eu
export_dir=${1:?Usage: bash pipeline/inspect_export.sh /absolute/path/to/actual-pipegen-export}
test -d "$export_dir" || { printf 'Missing export directory\n'; exit 1; }
printf 'Actual export files:\n'
find "$export_dir" -maxdepth 3 -type f -print
printf '\nGenerated run scripts (read and inspect before running):\n'
find "$export_dir" -maxdepth 3 -type f -name run.sh -exec sh -c 'printf "\n%s\n" "$1"; sed -n "1,200p" "$1"' sh '{}' \;
printf '\nPotential model/config artifacts:\n'
find "$export_dir" -type f \( -name '*.engine' -o -name '*.plan' -o -name '*.onnx' -o -name '*.txt' -o -name '*.yaml' -o -name '*.yml' \) -print
printf '\nNext: inspect dependencies/paths; run only the actual generated run.sh from its export directory.\n'
