# Halfspeed

An audio plugin that plays whatever goes through it at half speed, in time with the song. Built as an Audio Unit (Logic), a VST3, and a standalone app.

## Build it on a Mac

You need Xcode (or its command line tools) and CMake (`brew install cmake`). Then:

    ./build-mac.sh

The first run downloads JUCE 9.0.7. The script installs the plugin into `~/Library/Audio/Plug-Ins` and checks it with Apple's validator. Restart Logic and find it under Audio FX > Audio Units > Radical.

## Controls

- **Speed**: 1/2, 1/4 or 1/8. Pitch drops with it: one, two or three octaves.
- **Cycle**: how often playback jumps back to the present. At 1/2 speed and 1 bar, you hear the first half of each bar stretched over the whole bar.
- **Fade**: crossfade at each jump. Shorter keeps drum hits sharp; longer smooths sustained sounds.
- **Mix**: blend with the original.

The cycle follows the host's bar lines while it plays, and runs freely at the host's tempo while it's stopped. It counts bars from the start of the song, so in a song that changes time signature the longer cycles can drift off the bar line.

In the window, both riders leave at the start of each cycle. Cyan is the input at normal speed; orange is what you hear.

## Code

- `source/HalfspeedEngine.h`: the sound. Plain C++, no JUCE.
- `source/PluginProcessor.*`: parameters, host tempo and position, saved state.
- `source/PluginEditor.*`: the window.
- `assets/`: the Orbitron typeface (SIL Open Font License), built into the plugin.
- `tests/engine_tests.cpp`: runs with every `build-mac.sh`.

JUCE is dual licensed (AGPLv3 or commercial). Check its terms before distributing the plugin.
