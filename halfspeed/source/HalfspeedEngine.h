#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

// The sound of the plugin, with no JUCE in it so it can be tested on its own.
//
// Everything coming in is recorded to a ring buffer. At the start of each cycle
// (say, one bar) a voice starts reading from "now" at 1/2, 1/4 or 1/8 speed, so it
// falls further and further behind the input. At the next cycle a new voice jumps
// back to "now" and the old one fades out. That jump is what keeps the effect in time.
//
// Read positions are counted in whole eighths of a sample. All three speeds step by
// a whole number of eighths, so there is no rounding drift, and eight precomputed
// filters cover every position a voice can land on.
class HalfspeedEngine
{
public:
    struct Settings
    {
        int stepEighths = 4;        // 4 = half speed, 2 = quarter, 1 = eighth
        double cycleBeats = 4.0;    // cycle length in quarter notes
        double fadeMs = 5.0;        // crossfade at each cycle start
        float mix = 1.0f;           // 0 = dry, 1 = slowed
    };

    struct Transport
    {
        bool playing = false;
        double beat = 0.0;          // host position in quarter notes, at the block start
        double bpm = 120.0;
    };

    void prepare (double newSampleRate, int channels)
    {
        sampleRate = newSampleRate;

        // 24 s holds four bars of 4/4 at 40 bpm. Slower than that, a voice restarts early.
        size_t length = 1;
        while (length < (size_t) (sampleRate * 24.0))
            length <<= 1;

        mask = (int64_t) length - 1;
        buffers.assign ((size_t) channels, std::vector<float> (length, 0.0f));
        buildFilters();
        reset();
    }

    void reset()
    {
        for (auto& b : buffers)
            std::fill (b.begin(), b.end(), 0.0f);

        voices = {};
        now = 0;
        beat = 0.0;
        cycleStart = 0.0;
        cycleLength = 0.0;
        mix = -1.0f;
        wasPlaying = false;
    }

    void process (float* const* audio, int channels, int samples,
                  const Settings& settings, const Transport& transport)
    {
        channels = std::min (channels, (int) buffers.size());

        if (channels == 0 || samples == 0)
            return;

        const auto beatsPerSample = std::max (1.0, transport.bpm) / (60.0 * sampleRate);
        const auto cycleSamples = settings.cycleBeats / beatsPerSample;
        const auto fadeSamples = std::clamp (settings.fadeMs * 0.001 * sampleRate, 1.0,
                                             std::max (1.0, cycleSamples * 0.5));
        const auto fadeStep = (float) (1.0 / fadeSamples);
        const auto mixStep = (float) (1.0 / (0.02 * sampleRate));

        if (mix < 0.0f)
            mix = settings.mix;

        followTransport (settings, transport);

        for (int i = 0; i < samples; ++i)
        {
            for (int c = 0; c < channels; ++c)
                buffers[(size_t) c][(size_t) (now & mask)] = audio[c][i];

            if (beat >= cycleStart + cycleLength)
            {
                cycleStart = cycleLength * std::floor (beat / cycleLength);
                startVoice();
            }
            else if (oldestReadTooFarBehind())
            {
                startVoice();
            }

            mix += std::clamp (settings.mix - mix, -mixStep, mixStep);

            std::array<float, maxChannels> wet {};

            for (auto& v : voices)
            {
                if (! v.active)
                    continue;

                v.level += v.releasing ? -fadeStep : fadeStep;

                if (v.level <= 0.0f)
                {
                    v.active = false;
                    continue;
                }

                v.level = std::min (v.level, 1.0f);

                // Sine-shaped fades keep loudness steady between two unrelated bits of audio.
                const auto gain = v.level < 1.0f ? std::sin (v.level * 1.57079633f) : 1.0f;

                for (int c = 0; c < std::min (channels, maxChannels); ++c)
                    wet[(size_t) c] += gain * read (buffers[(size_t) c], v.positionEighths);

                v.positionEighths += settings.stepEighths;
            }

            for (int c = 0; c < std::min (channels, maxChannels); ++c)
                audio[c][i] += mix * (wet[(size_t) c] - audio[c][i]);

            beat += beatsPerSample;
            ++now;
        }
    }

    // How far through the current cycle we are, 0 to 1. For the display.
    double cycleProgress() const
    {
        return cycleLength > 0.0 ? std::clamp ((beat - cycleStart) / cycleLength, 0.0, 1.0) : 0.0;
    }

    static constexpr int taps = 32;

private:
    static constexpr int maxChannels = 2;
    static constexpr int half = taps / 2;

    struct Voice
    {
        bool active = false, releasing = false;
        float level = 0.0f;
        int64_t positionEighths = 0;
    };

    void followTransport (const Settings& settings, const Transport& transport)
    {
        bool jumped = false;

        if (transport.playing)
        {
            // Hosts report positions with a little rounding noise. Only a real move
            // (play, seek, loop) restarts the cycle; noise just nudges the clock.
            jumped = ! wasPlaying || std::abs (transport.beat - beat) > 0.01;
            beat = transport.beat;
        }

        wasPlaying = transport.playing;

        if (jumped || std::abs (settings.cycleBeats - cycleLength) > 1e-9)
        {
            cycleLength = settings.cycleBeats;
            cycleStart = cycleLength * std::floor (beat / cycleLength);
            startVoice();
        }
    }

    void startVoice()
    {
        auto* target = &voices[0];

        for (auto& v : voices)
        {
            v.releasing = true;

            if (! v.active)
                v.level = 0.0f;

            if (v.level < target->level)
                target = &v;
        }

        // Start half a filter behind "now", because the filter reads ahead by that much.
        *target = { true, false, 0.0f, (now - half) * 8 };
    }

    bool oldestReadTooFarBehind() const
    {
        for (const auto& v : voices)
            if (v.active && ! v.releasing)
                return now - (v.positionEighths >> 3) > mask - (int64_t) (sampleRate * 0.5);

        return false;
    }

    float read (const std::vector<float>& buffer, int64_t positionEighths) const
    {
        const auto& filter = filters[(size_t) (positionEighths & 7)];
        const auto first = (positionEighths >> 3) - half + 1;
        float sum = 0.0f;

        for (int t = 0; t < taps; ++t)
            sum += filter[(size_t) t] * buffer[(size_t) ((first + t) & mask)];

        return sum;
    }

    void buildFilters()
    {
        constexpr double pi = 3.14159265358979323846;

        for (int phase = 0; phase < 8; ++phase)
        {
            auto& filter = filters[(size_t) phase];
            double total = 0.0;

            for (int t = 0; t < taps; ++t)
            {
                const auto x = (t - half + 1) - phase / 8.0;
                const auto sinc = std::abs (x) < 1e-9 ? 1.0 : std::sin (pi * x) / (pi * x);
                const auto window = 0.42 + 0.5 * std::cos (pi * x / half) + 0.08 * std::cos (2.0 * pi * x / half);
                filter[(size_t) t] = (float) (sinc * window);
                total += sinc * window;
            }

            for (auto& f : filter)
                f = (float) (f / total);
        }
    }

    double sampleRate = 44100.0;
    std::vector<std::vector<float>> buffers;
    std::array<std::array<float, taps>, 8> filters {};
    std::array<Voice, 4> voices {};
    int64_t mask = 0, now = 0;
    double beat = 0.0, cycleStart = 0.0, cycleLength = 0.0;
    float mix = -1.0f;
    bool wasPlaying = false;
};
