#pragma once
#include <juce_audio_basics/juce_audio_basics.h>
#include <vector>

// Everything ChopLab works out about a sample when you load it.
struct Analysis
{
    int keyRoot = -1;           // 0 = C ... 11 = B, -1 = nothing tonal found
    bool isMinor = false;
    float tuningCents = 0.0f;   // how far the recording sits from A = 440
    double bpm = 0.0;           // 0 = no steady pulse found

    struct Onset { int position; float strength; };
    std::vector<Onset> onsets;  // in time order
};

Analysis analyse (const juce::AudioBuffer<float>&, double sampleRate);

// The strongest transients as chop start points. Always includes the start of the file.
std::vector<int> chopsFromOnsets (const Analysis&, int numSamples, int maxChops);
std::vector<int> evenChops (int numSamples, int numChops);

juce::String noteName (int pitchClass);
