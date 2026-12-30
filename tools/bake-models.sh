#!/bin/sh
# Rebuild some models and compress them: tools/bake-models.sh bridges innoshima tatara
# PYTHON must have bpy (see README). With no names after the script, everything in it is rebuilt.
set -e
cd "$(dirname "$0")/.."; s=$1; shift
"${PYTHON:-python3}" "tools/blender/$s.py" "$@" | grep '^\[' ; npm run --silent models
