# ChopLab

A sampler plugin for Logic. Drop in a sample and it finds the key, the tempo and up to 16 chops, then lets you
change pitch and speed independently and play the chops from a keyboard or pads.

## Install on a Mac

You need macOS 11 or later, Apple's command line tools (`xcode-select --install`) and CMake (`brew install cmake`).

    ./install.sh

Restart Logic, add a Software Instrument track, and choose AU Instruments > Radical Graphics > ChopLab.
A standalone app is built too, under `build/ChopLab_artefacts/Release/Standalone`.

## Use

- Drop an audio file from Finder on the waveform, or click Load sample.
- Play from C3 upwards. Musical Typing (Cmd-K in Logic) works. Pad controllers usually want the C1 setting.
- Drag a marker to move a chop, double-click to add one, Option-click a marker to remove it.
- Pick a key from the menu to shift the sample there by the shortest route, tuning included.
- Turn on Follow Logic's tempo to lock the sample to the project. If the tempo reads half or double, use /2 or x2.

Projects store the path to the sample, so keep the file where it is. If it moves, drop it in again.

## Where things live

| To change | Look in |
| --- | --- |
| Colours, layout, controls on screen | `src/PluginEditor.cpp`, colours at the top of `PluginEditor.h` |
| Parameters, playback, saving | `src/PluginProcessor.cpp` |
| Pitch and time stretching | `src/Kit.cpp` |
| Key, tempo and chop detection | `src/Analysis.cpp` |

Pitch and speed are rendered in the background, one chop at a time, whenever a setting settles. Pads play finished
audio, so attacks are tight and the CPU load is small. The cost is a short wait after turning a knob, and that
pitch can't glide while a note is sounding.

## Test

    cmake -S . -B build -DCHOPLAB_TESTS=ON && cmake --build build --target ChopLabTests --parallel
    build/ChopLabTests_artefacts/Release/ChopLabTests

## Licences

[JUCE](https://juce.com) is AGPLv3 or commercial, so settle which applies before distributing the plugin.
[Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch) is MIT.
