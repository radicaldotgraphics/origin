#include "Analysis.h"
#include <juce_dsp/juce_dsp.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <complex>
#include <numeric>

namespace
{
std::vector<float> toMono (const juce::AudioBuffer<float>& in)
{
    std::vector<float> mono ((size_t) in.getNumSamples(), 0.0f);
    for (int c = 0; c < in.getNumChannels(); ++c)
        juce::FloatVectorOperations::addWithMultiply (mono.data(), in.getReadPointer (c),
                                                      1.0f / (float) in.getNumChannels(), in.getNumSamples());
    return mono;
}

// Calls frameFn (frameIndex, magnitudes) for each windowed FFT frame, centred on frameIndex * hop.
template <typename Fn>
void forEachFrame (const std::vector<float>& x, int order, int hop, Fn&& frameFn)
{
    const int size = 1 << order;
    juce::dsp::FFT fft (order);
    juce::dsp::WindowingFunction<float> window ((size_t) size, juce::dsp::WindowingFunction<float>::hann);
    std::vector<float> data ((size_t) size * 2);

    for (int frame = 0; frame * hop < (int) x.size(); ++frame)
    {
        std::fill (data.begin(), data.end(), 0.0f);
        const int start = frame * hop - size / 2;
        for (int i = std::max (0, -start); i < size && start + i < (int) x.size(); ++i)
            data[(size_t) i] = x[(size_t) (start + i)];

        window.multiplyWithWindowingTable (data.data(), (size_t) size);
        fft.performFrequencyOnlyForwardTransform (data.data(), true);
        frameFn (frame, data.data());
    }
}

//==============================================================================
// Key: collect spectral peaks into 12 pitch classes, then see which of the 24
// major/minor key profiles the result correlates with best (Krumhansl-Schmuckler).
void detectKey (const std::vector<float>& x, double sampleRate, Analysis& result)
{
    const int order = sampleRate > 60000.0 ? 15 : 14;
    const int size = 1 << order;
    const double binHz = sampleRate / size;
    const int lowBin = (int) std::ceil (60.0 / binHz), highBin = (int) (2000.0 / binHz);

    struct Peak { double pitch; double weight; };
    std::vector<Peak> peaks;

    forEachFrame (x, order, size / 4, [&] (int, const float* mag)
    {
        const float loudest = *std::max_element (mag + lowBin, mag + highBin);
        if (loudest < 1.0e-3f * (float) size / 4.0f)
            return;

        for (int b = lowBin; b < highBin; ++b)
        {
            if (mag[b] < loudest * 0.03f || mag[b] <= mag[b - 1] || mag[b] < mag[b + 1])
                continue;
            // Fit a parabola through the log magnitudes to find the frequency between bins.
            const double l = std::log (mag[b - 1] + 1e-9), m = std::log (mag[b] + 1e-9), r = std::log (mag[b + 1] + 1e-9);
            const double denominator = l - 2.0 * m + r;
            const double offset = std::abs (denominator) > 1e-9 ? 0.5 * (l - r) / denominator : 0.0;
            const double hz = (b + offset) * binHz;
            peaks.push_back ({ 69.0 + 12.0 * std::log2 (hz / 440.0), std::sqrt ((double) mag[b]) });
        }
    });

    if (peaks.empty())
        return;

    // Old records rarely sit exactly at A = 440, so measure the offset before rounding to notes.
    std::complex<double> phase;
    for (auto& p : peaks)
        phase += std::polar (p.weight, juce::MathConstants<double>::twoPi * p.pitch);
    // Notes line up on a semitone grid; drum noise lands anywhere. If nothing lines up, there is no key.
    double totalWeight = 0.0;
    for (auto& p : peaks)
        totalWeight += p.weight;
    if (std::abs (phase) / totalWeight < 0.15)
        return;
    const double tuning = std::arg (phase) / juce::MathConstants<double>::twoPi;

    std::array<double, 12> chroma {};
    for (auto& p : peaks)
        chroma[(size_t) (((int) std::lround (p.pitch - tuning) % 12 + 12) % 12)] += p.weight;

    static constexpr double major[] { 6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88 };
    static constexpr double minor[] { 6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17 };

    auto correlation = [&chroma] (const double* profile, int root)
    {
        const double meanC = std::accumulate (chroma.begin(), chroma.end(), 0.0) / 12.0;
        const double meanP = std::accumulate (profile, profile + 12, 0.0) / 12.0;
        double cp = 0, cc = 0, pp = 0;
        for (int i = 0; i < 12; ++i)
        {
            const double c = chroma[(size_t) ((i + root) % 12)] - meanC, p = profile[i] - meanP;
            cp += c * p;  cc += c * c;  pp += p * p;
        }
        return cc > 0 ? cp / std::sqrt (cc * pp) : 0.0;
    };

    double best = 0.35; // anything weaker is effectively drums or noise
    for (int root = 0; root < 12; ++root)
        for (bool isMinor : { false, true })
            if (const double score = correlation (isMinor ? minor : major, root); score > best)
            {
                best = score;
                result.keyRoot = root;
                result.isMinor = isMinor;
            }

    if (result.keyRoot >= 0)
        result.tuningCents = (float) (tuning * 100.0);
}

//==============================================================================
// Spectral flux: how much new energy appears in each frame. Peaks are note or drum onsets.
std::vector<float> onsetEnvelope (const std::vector<float>& x, int order, int hop)
{
    const int bins = 1 << (order - 1);
    std::vector<float> previous ((size_t) bins, 0.0f), envelope;
    forEachFrame (x, order, hop, [&] (int, const float* mag)
    {
        float flux = 0.0f;
        for (int b = 1; b < bins; ++b)
        {
            const float level = std::log1p (mag[b]);
            flux += std::max (0.0f, level - previous[(size_t) b]);
            previous[(size_t) b] = level;
        }
        envelope.push_back (flux);
    });
    return envelope;
}

double detectTempo (const std::vector<float>& envelope, double frameRate, double lengthSeconds)
{
    const int n = (int) envelope.size();
    if (lengthSeconds < 1.5)
        return 0.0;

    const float mean = std::accumulate (envelope.begin(), envelope.end(), 0.0f) / (float) n;
    std::vector<double> autocorrelation ((size_t) std::min (n, (int) (frameRate * 4.2)), 0.0);
    for (int lag = 0; lag < (int) autocorrelation.size(); ++lag)
    {
        for (int i = 0; i + lag < n; ++i)
            autocorrelation[(size_t) lag] += (envelope[(size_t) i] - mean) * (envelope[(size_t) (i + lag)] - mean);
        autocorrelation[(size_t) lag] /= (n - lag);
    }
    if (autocorrelation[0] <= 1e-9)
        return 0.0;

    // For each candidate, average the self-similarity at a half, 1, 2, 3 and 4 beats, leaning gently towards 100 BPM.
    // A trimmed loop is a whole number of bars long, so tempos that divide the file neatly get a boost.
    auto fitsLoop = [lengthSeconds] (double bpm, double tolerance)
    {
        if (lengthSeconds < 40.0)
            for (int beats : { 4, 8, 16, 32, 64 })
                if (std::abs (beats * 60.0 / lengthSeconds / bpm - 1.0) < tolerance)
                    return beats * 60.0 / lengthSeconds;
        return 0.0;
    };

    double best = 0.0, bestScore = 0.0;
    for (double bpm = 60.0; bpm <= 180.0; bpm += 0.1)
    {
        double sum = 0.0, used = 0.0;
        // The half beat matters too: without it, dotted rhythms pull the answer to two thirds of the tempo.
        for (double beat : { 0.5, 1.0, 2.0, 3.0, 4.0 })
        {
            const double lag = beat * 60.0 / bpm * frameRate;
            const auto i = (size_t) lag;
            // Long lags in a short file overlap too little to trust.
            if (i + 1 >= autocorrelation.size() || lag > n * 0.75)
                break;
            const double f = lag - (double) i;
            sum += autocorrelation[i] * (1.0 - f) + autocorrelation[i + 1] * f;
            used += 1.0;
        }
        if (used < 2.0)
            continue;
        const double octaves = std::log2 (bpm / 100.0);
        const double score = sum / used / autocorrelation[0] * std::exp (-0.5 * octaves * octaves / 0.64)
                           * (fitsLoop (bpm, 0.01) > 0.0 ? 1.3 : 1.0);
        if (score > bestScore) { bestScore = score; best = bpm; }
    }
    if (bestScore < 0.08)
        return 0.0;

    // The same idea pins the tempo down exactly.
    if (const double exact = fitsLoop (best, 0.015); exact > 0.0)
        return exact;
    return best;
}

std::vector<Analysis::Onset> pickOnsets (const std::vector<float>& x, const std::vector<float>& envelope,
                                         int hop, double sampleRate)
{
    std::vector<Analysis::Onset> onsets;
    const int n = (int) envelope.size();
    const int around = (int) (0.10 * sampleRate / hop);
    const int minGap = (int) (0.08 * sampleRate);
    const float peak = *std::max_element (envelope.begin(), envelope.end());

    if (peak <= 0.0f)
        return onsets;

    for (int i = 0; i < n; ++i)
    {
        const int from = std::max (0, i - around), to = std::min (n, i + around + 1);
        const float mean = std::accumulate (envelope.begin() + from, envelope.begin() + to, 0.0f) / (float) (to - from);
        const int near = std::max (1, around / 3);
        const float localMax = *std::max_element (envelope.begin() + std::max (0, i - near),
                                                  envelope.begin() + std::min (n, i + near + 1));
        if (envelope[(size_t) i] < localMax || envelope[(size_t) i] < mean * 1.4f + peak * 0.04f)
            continue;

        // Frames are coarse, so look at the waveform itself for the exact start. Differencing the signal
        // favours the bright edge of a hit over a low note swelling underneath it.
        const int block = std::max (16, (int) (sampleRate * 0.0015));
        const int searchFrom = std::max (block + 1, (i - 1) * hop), searchTo = std::min ((int) x.size() - block, (i + 3) * hop);
        auto energy = [&] (int start)
        {
            float e = 1.0e-7f;
            for (int k = start; k < start + block; ++k)
                e += juce::square (x[(size_t) k] - x[(size_t) (k - 1)]);
            return e;
        };
        int position = i * hop;
        float steepest = 0.0f;
        for (int s = searchFrom; s < searchTo; s += block / 8)
            if (const float rise = energy (s) / energy (s - block); rise > steepest) { steepest = rise; position = s; }

        const float strength = envelope[(size_t) i] - mean;
        position = juce::jlimit (0, (int) x.size() - 1, position);
        if (! onsets.empty() && position - onsets.back().position < minGap)
        {
            if (strength > onsets.back().strength) onsets.back() = { position, strength };
        }
        else
            onsets.push_back ({ position, strength });
    }
    return onsets;
}
} // namespace

Analysis analyse (const juce::AudioBuffer<float>& audio, double sampleRate)
{
    Analysis result;
    if (audio.getNumSamples() < 1024 || audio.getNumChannels() == 0)
        return result;

    const auto mono = toMono (audio);
    detectKey (mono, sampleRate, result);

    constexpr int order = 10, hop = 256;
    const auto envelope = onsetEnvelope (mono, order, hop);
    result.bpm = detectTempo (envelope, sampleRate / hop, audio.getNumSamples() / sampleRate);
    result.onsets = pickOnsets (mono, envelope, hop, sampleRate);
    return result;
}

std::vector<int> chopsFromOnsets (const Analysis& analysis, int numSamples, int maxChops)
{
    auto onsets = analysis.onsets;
    std::sort (onsets.begin(), onsets.end(), [] (auto& a, auto& b) { return a.strength > b.strength; });

    std::vector<int> starts { 0 };
    const int edge = std::min (2000, numSamples / 50);
    for (auto& o : onsets)
        if ((int) starts.size() < maxChops && o.position > edge && o.position < numSamples - edge)
            starts.push_back (o.position);
    std::sort (starts.begin(), starts.end());
    return starts;
}

std::vector<int> evenChops (int numSamples, int numChops)
{
    std::vector<int> starts;
    for (int i = 0; i < numChops; ++i)
        starts.push_back ((int) ((juce::int64) numSamples * i / numChops));
    return starts;
}

juce::String noteName (int pitchClass)
{
    static const char* const names[] { "C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B" };
    return names[((pitchClass % 12) + 12) % 12];
}
