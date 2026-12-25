#!/bin/bash
# Builds ChopLab, installs it for the current user, and checks it with Apple's validator.
set -euo pipefail
cd "$(dirname "$0")"

if [[ "$(uname)" != "Darwin" ]]; then
    echo "Run this on the Mac that has Logic."; exit 1
fi
if ! xcode-select -p >/dev/null 2>&1; then
    echo "Apple's compiler is missing. Run:  xcode-select --install"; exit 1
fi
if ! command -v cmake >/dev/null; then
    echo "CMake is missing. Run:  brew install cmake   (or download it from cmake.org)"; exit 1
fi

echo "Building. The first run downloads JUCE and takes several minutes."
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --target ChopLab_AU ChopLab_Standalone --parallel "$(sysctl -n hw.ncpu)"

# macOS caches its plugin list; restarting this makes it notice the new one.
killall -9 AudioComponentRegistrar 2>/dev/null || true
sleep 1

echo "Checking the plugin with auval."
if auval -v aumu Chop Rdcl > build/auval.log 2>&1; then
    echo
    echo "ChopLab passed and is installed. Restart Logic, then on a Software Instrument track choose"
    echo "AU Instruments > Radical Graphics > ChopLab."
else
    tail -30 build/auval.log
    echo
    echo "It built, but auval reported a problem. The full log is in build/auval.log"; exit 1
fi
