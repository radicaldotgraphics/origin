#include "../source/HalfspeedEngine.h"
#include <cstdio>
#include <functional>

static int failures = 0;
static void check (bool ok, const char* what, double value)
{
    std::printf ("%s  %s (%.6g)\n", ok ? "ok  " : "FAIL", what, value);
    failures += ok ? 0 : 1;
}

constexpr double sr = 48000.0, pi = 3.14159265358979323846;

// 120 bpm, so one beat is 24000 samples and a 4-beat cycle is 96000.
static std::vector<float> run (const std::function<float (int)>& input, int length,
                               HalfspeedEngine::Settings s, int block = 512,
                               bool playing = true, double hostNoise = 0.0)
{
    HalfspeedEngine e;
    e.prepare (sr, 2);
    std::vector<float> left ((size_t) length), right;
    for (int i = 0; i < length; ++i)
        left[(size_t) i] = input (i);
    right = left;

    for (int start = 0, n = 0; start < length; start += block, ++n)
    {
        float* ch[] = { left.data() + start, right.data() + start };
        const auto noise = (n & 1) ? hostNoise : -hostNoise;
        e.process (ch, 2, std::min (block, length - start), s, { playing, start / 24000.0 + noise, 120.0 });
    }
    check (left == right, "both channels match", 0);
    return left;
}

static double level (const std::vector<float>& x, int from, int to, double hz)
{
    double re = 0, im = 0;
    for (int i = from; i < to; ++i)
    {
        const auto w = 0.5 - 0.5 * std::cos (2 * pi * (i - from) / (to - from));
        re += w * x[(size_t) i] * std::cos (2 * pi * hz * i / sr);
        im += w * x[(size_t) i] * std::sin (2 * pi * hz * i / sr);
    }
    return 4.0 * std::sqrt (re * re + im * im) / (to - from);
}

static double maxStep (const std::vector<float>& x)
{
    double m = 0;
    for (size_t i = 1; i < x.size(); ++i)
        m = std::max (m, (double) std::abs (x[i] - x[i - 1]));
    return m;
}

int main()
{
    auto sine = [] (double hz) { return [hz] (int i) { return (float) std::sin (2 * pi * hz * i / sr); }; };

    for (int step : { 4, 2, 1 })
    {
        const auto out = run (sine (4000), 96000, { step, 4.0, 5.0, 1.0f });
        const auto a = level (out, 10000, 90000, 4000.0 * step / 8);
        check (std::abs (a - 1.0) < 0.001, "a tone comes out slowed, at full level", a);
        check (level (out, 10000, 90000, 4000) < 0.001, "none of the original pitch remains", level (out, 10000, 90000, 4000));
    }

    {
        // Slowing leaves mirror images of the source above it; the filter should bury them.
        const auto out = run (sine (15000), 96000, { 4, 4.0, 5.0, 1.0f });
        check (level (out, 10000, 90000, 16500) < 0.001, "no mirror tone from a 15 kHz input", level (out, 10000, 90000, 16500));
    }

    {
        // Clicks on beats 0, 1, 2, 3 of each cycle: half speed puts them on beats 0 and 2.
        auto clicks = [] (int i) { return i % 24000 == 1000 ? 1.0f : 0.0f; };
        const auto out = run (clicks, 192000, { 4, 4.0, 1.0, 1.0f });
        for (int at : { 2000, 50000, 98000, 146000 })
        {
            double peak = 0;
            for (int i = at + 28; i < at + 37; ++i)
                peak = std::max (peak, (double) std::abs (out[(size_t) i]));
            check (peak > 0.9, "click lands twice as far into the cycle", at);
        }
        double stray = 0;
        for (int i = 0; i < 192000; ++i)
            if (const auto d = (i % 48000) - 2032; std::abs (d) > 80)
                stray = std::max (stray, (double) std::abs (out[(size_t) i]));
        check (stray < 1e-4, "no clicks anywhere else", stray);
    }

    {
        const auto plain = sine (100);
        const auto out = run (plain, 48000, { 4, 4.0, 5.0, 0.0f });
        double diff = 0;
        for (int i = 0; i < 48000; ++i)
            diff = std::max (diff, (double) std::abs (out[(size_t) i] - plain (i)));
        check (diff == 0, "mix at 0 leaves the input untouched", diff);
    }

    {
        // 137 Hz never lines up with the cycle, so each restart is a jump that must be faded.
        const HalfspeedEngine::Settings s { 4, 0.5, 5.0, 1.0f };
        const auto big = run (sine (137), 480000, s, 4096), small = run (sine (137), 480000, s, 37);
        check (maxStep (big) < 0.03, "no pops at cycle restarts", maxStep (big));
        double diff = 0;
        for (size_t i = 0; i < big.size(); ++i)
            diff = std::max (diff, (double) std::abs (big[i] - small[i]));
        check (diff < 0.02, "buffer size doesn't change the sound", diff);

        const auto noisy = run (sine (137), 480000, { 4, 4.0, 5.0, 1.0f }, 500, true, 1e-6);
        check (maxStep (noisy) < 0.03, "rounding noise in the host clock is harmless", maxStep (noisy));
        const auto a = level (noisy, 100000, 190000, 68.5);
        check (std::abs (a - 1.0) < 0.001, "and doesn't restart the cycle twice", a);
    }

    {
        const auto out = run (sine (4000), 96000, { 4, 4.0, 5.0, 1.0f }, 512, false);
        const auto a = level (out, 10000, 90000, 2000);
        check (std::abs (a - 1.0) < 0.001, "still works with the transport stopped", a);
    }

    {
        // Transport jumping every block: worst case for overlapping voices.
        HalfspeedEngine e;
        e.prepare (sr, 1);
        double peak = 0;
        int n = 0;
        for (int b = 0; b < 20000; ++b)
        {
            float x[64];
            for (auto& v : x) v = (float) std::sin (0.05 * n++);
            float* ch[] = { x };
            // Also covers 20 bpm, where a cycle outlasts the recording buffer.
            const bool seeking = b < 1000;
            e.process (ch, 1, 64, { 1, 16.0, 100.0, 1.0f }, { seeking, seeking ? (b * 7) % 50 : 0.0, 20.0 });
            for (auto v : x) peak = std::max (peak, std::isfinite (v) ? (double) std::abs (v) : 1e9);
        }
        check (peak < 2.1, "stays bounded under constant seeking and very slow tempos", peak);
    }

    std::printf (failures ? "\n%d FAILED\n" : "\nall passed\n", failures);
    return failures ? 1 : 0;
}
