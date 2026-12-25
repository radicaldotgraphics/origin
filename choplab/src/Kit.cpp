#include "Kit.h"

#if defined(__clang__)
 #pragma clang diagnostic push
 #pragma clang diagnostic ignored "-Weverything"
#elif defined(__GNUC__)
 #pragma GCC diagnostic push
 #pragma GCC diagnostic ignored "-Wall"
 #pragma GCC diagnostic ignored "-Wextra"
#endif
#include <signalsmith-stretch/signalsmith-stretch.h>
#if defined(__clang__)
 #pragma clang diagnostic pop
#elif defined(__GNUC__)
 #pragma GCC diagnostic pop
#endif

#include <atomic>
#include <cmath>
#include <thread>

std::shared_ptr<const Kit> renderKit (const juce::AudioBuffer<float>& source, double sourceSampleRate,
                                      const RenderSpec& spec, const std::function<bool()>& shouldStop)
{
    const int channels = source.getNumChannels(), total = source.getNumSamples();
    const bool needsStretch = std::abs (spec.semitones) > 1e-4 || std::abs (spec.speed - 1.0) > 1e-4;

    auto kit = std::make_shared<Kit>();
    kit->pads.resize (spec.starts.size());

    // Chops don't depend on each other, so several threads each take the next one until none are left.
    std::atomic<size_t> nextChop { 0 };
    std::atomic<bool> stopped { false };
    auto work = [&]
    {
        signalsmith::stretch::SignalsmithStretch<float> stretch (1);
        if (needsStretch)
        {
            // Twice the overlap of the library's default. It costs time, which we have, and holds low notes in tune.
            stretch.configure (channels, (int) (sourceSampleRate * 0.12), (int) (sourceSampleRate * 0.015));
            // Above ~8 kHz the shift eases off, which keeps hats and air from sounding brittle.
            stretch.setTransposeSemitones ((float) spec.semitones, (float) (8000.0 / sourceSampleRate));
        }

        for (size_t i = nextChop++; i < spec.starts.size(); i = nextChop++)
        {
            if (stopped || shouldStop())
            {
                stopped = true;
                return;
            }

            const int start = spec.starts[i];
            const int end = i + 1 < spec.starts.size() ? spec.starts[i + 1] : total;
            const int length = std::max (1, end - start);

            juce::AudioBuffer<float> chop;
            if (needsStretch)
            {
                // Each chop is stretched on its own so nothing from the previous one smears into its attack.
                // It gets some extra audio at the end to run into, which is then thrown away.
                const int outLength = std::max (1, (int) std::lround (length / spec.speed));
                const int extraOut = stretch.outputLatency() + stretch.blockSamples()
                                   + (int) std::ceil (stretch.inputLatency() / spec.speed);
                const int paddedOut = outLength + extraOut;
                const int paddedIn = (int) std::lround (paddedOut * spec.speed);

                juce::AudioBuffer<float> in (channels, paddedIn), out (channels, paddedOut);
                in.clear();
                for (int c = 0; c < channels; ++c)
                    in.copyFrom (c, 0, source, c, start, std::min (paddedIn, total - start));

                stretch.exact (in.getArrayOfReadPointers(), paddedIn, out.getArrayOfWritePointers(), paddedOut);
                chop.setSize (channels, outLength);
                for (int c = 0; c < channels; ++c)
                    chop.copyFrom (c, 0, out, c, 0, outLength);
            }
            else
            {
                chop.setSize (channels, length);
                for (int c = 0; c < channels; ++c)
                    chop.copyFrom (c, 0, source, c, start, length);
            }

            const double ratio = sourceSampleRate / spec.outputSampleRate;
            if (std::abs (ratio - 1.0) > 1e-6)
            {
                const int outLength = std::max (1, (int) (chop.getNumSamples() / ratio));
                juce::AudioBuffer<float> resampled (channels, outLength);
                for (int c = 0; c < channels; ++c)
                {
                    // The interpolator delays its output, so feed it silence at the end and skip the delay.
                    const int delay = (int) std::ceil (juce::WindowedSincInterpolator::getBaseLatency() / ratio);
                    std::vector<float> in ((size_t) (chop.getNumSamples() + (int) (delay * ratio) + 256), 0.0f);
                    std::copy (chop.getReadPointer (c), chop.getReadPointer (c) + chop.getNumSamples(), in.begin());
                    std::vector<float> out ((size_t) (outLength + delay));
                    juce::WindowedSincInterpolator interpolator;
                    interpolator.process (ratio, in.data(), out.data(), (int) out.size());
                    std::copy (out.begin() + delay, out.end(), resampled.getWritePointer (c));
                }
                chop = std::move (resampled);
            }

            // A few milliseconds of fade so chops never end on a click.
            const int fade = std::min (chop.getNumSamples(), (int) (spec.outputSampleRate * 0.003));
            chop.applyGainRamp (chop.getNumSamples() - fade, fade, 1.0f, 0.0f);
            kit->pads[i] = std::move (chop);
        }
    };

    const auto cores = juce::jlimit (1u, 8u, std::thread::hardware_concurrency());
    std::vector<std::thread> helpers;
    for (size_t i = 1; i < std::min ((size_t) cores, spec.starts.size()); ++i)
        helpers.emplace_back (work);
    work();
    for (auto& h : helpers)
        h.join();

    if (stopped)
        return nullptr;
    return kit;
}
