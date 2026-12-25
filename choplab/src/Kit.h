#pragma once
#include <juce_audio_basics/juce_audio_basics.h>
#include <functional>
#include <memory>
#include <vector>

// What to render: how far to shift, how fast to play, and where the chops start.
struct RenderSpec
{
    double semitones = 0.0;
    double speed = 1.0;             // 2 = twice as fast
    double outputSampleRate = 44100.0;
    std::vector<int> starts;        // chop starts, in source samples

    bool operator== (const RenderSpec& o) const
    {
        return std::abs (semitones - o.semitones) < 1e-4 && std::abs (speed - o.speed) < 1e-5
            && std::abs (outputSampleRate - o.outputSampleRate) < 1e-3 && starts == o.starts;
    }
    bool operator!= (const RenderSpec& o) const { return ! (*this == o); }
};

// Finished audio, one buffer per pad. Never changes once built, so the audio thread can read it freely.
struct Kit
{
    std::vector<juce::AudioBuffer<float>> pads;
};

// Returns nullptr if shouldStop says the result is no longer wanted. shouldStop is called from several threads.
std::shared_ptr<const Kit> renderKit (const juce::AudioBuffer<float>& source, double sourceSampleRate,
                                      const RenderSpec&, const std::function<bool()>& shouldStop);
