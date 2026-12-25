#!/bin/bash
# Builds Halfspeed, installs it for this user, and runs Apple's Audio Unit validator.
set -euo pipefail
cd "$(dirname "$0")"

command -v cmake >/dev/null || { echo "CMake is missing. Install it with: brew install cmake"; exit 1; }
xcode-select -p >/dev/null 2>&1 || { echo "Xcode's tools are missing. Install them with: xcode-select --install"; exit 1; }

cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --parallel
ctest --test-dir build -C Release --output-on-failure

# Make macOS notice the new version before validating it.
killall -9 AudioComponentRegistrar 2>/dev/null || true
auval -v aufx Hspd Rdcl

echo
echo "Done. Restart Logic, then look under Audio FX > Audio Units > Radical > Halfspeed."
