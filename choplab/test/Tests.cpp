// Checks the analysis and the sampler against audio whose answers are known.
//   ChopLabTests [screenshot.png]
#include "PluginEditor.h"
#include <iostream>

static int failures = 0;
static void check (bool ok, const juce::String& what)
{
    std::cout << (ok ? "  ok    " : "  FAIL  ") << what << std::endl;
    failures += ok ? 0 : 1;
}

static void addTone (juce::AudioBuffer<float>& b, double sr, double startSec, double lengthSec, double midiNote, float level)
{
    const double hz = 440.0 * std::pow (2.0, (midiNote - 69.0) / 12.0);
    const int start = (int) (startSec * sr), n = (int) (lengthSec * sr);
    for (int i = 0; i < n && start + i < b.getNumSamples(); ++i)
    {
        float v = 0.0f;
        for (int h = 1; h <= 5; ++h)
            v += (float) std::sin (juce::MathConstants<double>::twoPi * hz * h * i / sr) / (float) (h * h);
        const float env = juce::jmin (1.0f, (float) i / 200.0f) * std::exp (-2.0f * (float) i / (float) n);
        for (int c = 0; c < b.getNumChannels(); ++c) b.addSample (c, start + i, v * env * level);
    }
}

static void addHit (juce::AudioBuffer<float>& b, double sr, double startSec, float level, juce::Random& random)
{
    const int start = (int) std::lround (startSec * sr);
    for (int i = 0; i < (int) (0.08 * sr) && start + i < b.getNumSamples(); ++i)
        for (int c = 0; c < b.getNumChannels(); ++c)
            b.addSample (c, start + i, (random.nextFloat() * 2.0f - 1.0f) * level * std::exp (-(float) i / (float) (0.015 * sr)));
}

// Eight beats: chords i-iv-V-i (minor) or I-V-vi-IV (major), a hit on each beat and a softer one between.
static juce::AudioBuffer<float> makeLoop (double sr, double bpm, int root, bool isMinor, double cents = 0, bool chords = true, bool drums = true)
{
    juce::Random random (7);
    const double beat = 60.0 / bpm;
    juce::AudioBuffer<float> b (2, (int) std::lround (8 * beat * sr));
    b.clear();
    const int minorRoots[] { 0, 5, 7, 0 }, majorRoots[] { 0, 7, 9, 5 };
    const bool minorThird[2][4] { { false, false, true, false }, { true, true, false, true } };
    for (int c = 0; chords && c < 4; ++c)
    {
        const double base = 48 + root + (isMinor ? minorRoots : majorRoots)[c] % 12 + cents / 100.0;
        for (double n : { 0.0, minorThird[isMinor ? 1 : 0][c] ? 3.0 : 4.0, 7.0 })
            addTone (b, sr, c * 2 * beat, 2 * beat, base + n, 0.12f);
    }
    for (int i = 0; drums && i < 16; ++i)
        addHit (b, sr, i * beat / 2, i % 2 == 0 ? 0.6f : 0.25f, random);
    return b;
}

// Searches 60 cents either side of the pitch we expect.
static double measurePitch (const float* x, int n, double sr, double expected)
{
    double best = 0, bestScore = -1e9;
    for (double hz = expected * 0.966; hz < expected * 1.035; hz *= 1.0003)
    {
        double re = 0, im = 0;
        for (int i = 0; i < n; ++i)
        {
            const double w = 0.5 - 0.5 * std::cos (juce::MathConstants<double>::twoPi * i / n);
            const double p = juce::MathConstants<double>::twoPi * hz * i / sr;
            re += w * x[i] * std::cos (p);  im += w * x[i] * std::sin (p);
        }
        if (const double s = re * re + im * im; s > bestScore) { bestScore = s; best = hz; }
    }
    return best;
}

struct TestPlayHead final : juce::AudioPlayHead
{
    double bpm = 120.0;
    juce::Optional<PositionInfo> getPosition() const override { PositionInfo p; p.setBpm (bpm); return p; }
};

template <typename Condition>
static bool waitFor (Condition&& condition, int milliseconds = 15000)
{
    for (int i = 0; i < milliseconds / 10; ++i) { if (condition()) return true; juce::Thread::sleep (10); }
    return false;
}

int main (int argc, char** argv)
{
    const juce::ScopedJuceInitialiser_GUI gui;
    constexpr double sr = 44100.0;

    std::cout << "Key and tempo" << std::endl;
    int right = 0, tempoRight = 0, untrimmedRight = 0;
    for (int root = 0; root < 12; ++root)
        for (bool isMinor : { false, true })
        {
            const double bpm = 72 + root * 6.5 + (isMinor ? 3 : 0);
            const auto a = analyse (makeLoop (sr, bpm, root, isMinor), sr);
            if (a.keyRoot == root && a.isMinor == isMinor) ++right;
            else std::cout << "        key: expected " << noteName (root) << (isMinor ? "m" : "") << ", got " << noteName (a.keyRoot) << (a.isMinor ? "m" : "") << std::endl;
            // Half and double time are both fair readings of a loop; the plugin has buttons for that.
            auto matches = [bpm] (double found) { return std::abs (found / bpm - 1) < 0.005 || std::abs (found / bpm - 2) < 0.01 || std::abs (found / bpm - 0.5) < 0.0025; };

            auto untrimmed = makeLoop (sr, bpm, root, isMinor);
            untrimmed.setSize (2, (int) (untrimmed.getNumSamples() * 0.83), true);
            const double found = analyse (untrimmed, sr).bpm;
            if (matches (found)) ++untrimmedRight;
            else std::cout << "        untrimmed tempo: expected " << bpm << ", got " << found << std::endl;

            if (matches (a.bpm)) ++tempoRight;
            else std::cout << "        tempo: expected " << bpm << ", got " << a.bpm << std::endl;
        }
    check (right == 24, juce::String (right) + "/24 keys");
    check (tempoRight == 24, juce::String (tempoRight) + "/24 loop tempos");
    check (untrimmedRight >= 20, juce::String (untrimmedRight) + "/24 tempos when the file is cut mid-bar");
    {
        const auto a = analyse (makeLoop (sr, 90, 9, true, 30), sr);
        check (std::abs (a.tuningCents - 30) < 5 && a.keyRoot == 9, "30 cents sharp measured as " + juce::String (a.tuningCents, 1));
        const auto drums = analyse (makeLoop (sr, 100, 0, false, 0, false, true), sr);
        check (drums.keyRoot < 0, "drums alone report no key");
        juce::AudioBuffer<float> silence (1, 100000); silence.clear();
        const auto s = analyse (silence, sr);
        check (s.keyRoot < 0 && s.bpm == 0 && chopsFromOnsets (s, 100000, 16).size() == 1, "silence is handled");
    }

    std::cout << "Chops" << std::endl;
    {
        const auto loop = makeLoop (sr, 96, 2, true);
        const auto starts = chopsFromOnsets (analyse (loop, sr), loop.getNumSamples(), 16);
        double worst = 0;
        for (int s : starts)
        {
            const double half = 60.0 / 96 / 2 * sr;
            worst = std::max (worst, std::abs (s - std::round (s / half) * half) / sr * 1000);
        }
        check (starts.size() == 16, juce::String ((int) starts.size()) + "/16 hits found");
        check (worst < 4.0, "worst chop is " + juce::String (worst, 2) + " ms off the hit");
    }

    std::cout << "Stretch and pitch" << std::endl;
    {
        juce::AudioBuffer<float> tone (1, (int) sr * 2);
        for (int i = 0; i < tone.getNumSamples(); ++i)
            tone.setSample (0, i, 0.5f * (float) std::sin (juce::MathConstants<double>::twoPi * 220.0 * i / sr));
        for (double semis : { -7.0, 0.0, 5.0 })
            for (double speed : { 0.75, 1.0, 1.5 })
                for (double rate : { 44100.0, 48000.0 })
                {
                    RenderSpec spec { semis, speed, rate, { 0, (int) sr } };
                    const auto kit = renderKit (tone, sr, spec, [] { return false; });
                    const auto& pad = kit->pads[1];
                    const double want = 220.0 * std::pow (2.0, semis / 12);
                    const double hz = measurePitch (pad.getReadPointer (0) + 4000, 16000, rate, want);
                    const double cents = 1200 * std::log2 (hz / want), seconds = pad.getNumSamples() / rate;
                    check (std::abs (cents) < 5 && std::abs (seconds - 1 / speed) < 0.001,
                           juce::String (semis) + " st, " + juce::String (speed) + "x, " + juce::String (rate) + " Hz: "
                           + juce::String (cents, 1) + " cents off, " + juce::String (seconds, 3) + " s, peak "
                           + juce::String (pad.getMagnitude (4000, 16000), 2));
                }

        // The attack should land at the start of the stretched chop, just as it does in the source.
        juce::Random random (3);
        juce::AudioBuffer<float> hit (1, (int) sr); hit.clear();
        addHit (hit, sr, 0.0, 0.8f, random);
        const auto kit = renderKit (hit, sr, { 3.0, 0.8, sr, { 0 } }, [] { return false; });
        const auto& out = kit->pads[0];
        int loudest = 0; float level = 0;
        for (int i = 0; i + 220 < 22050; i += 55)
            if (const float r = out.getRMSLevel (0, i, 220); r > level) { level = r; loudest = i; }
        check (loudest < 0.02 * sr, "stretched hit is loudest " + juce::String (loudest / sr * 1000, 1) + " ms in");
    }

    std::cout << "Plugin" << std::endl;
    const auto file = juce::File::createTempFile (".wav");
    {
        const auto loop = makeLoop (sr, 90, 9, true);
        juce::WavAudioFormat wav;
        std::unique_ptr<juce::OutputStream> stream = file.createOutputStream();
        auto writer = wav.createWriterFor (stream, juce::AudioFormatWriterOptions().withSampleRate (sr).withNumChannels (2).withBitsPerSample (24));
        writer->writeFromAudioSampleBuffer (loop, 0, loop.getNumSamples());
    }
    {
        ChopLabProcessor p;
        TestPlayHead playHead;
        p.setPlayHead (&playHead);
        p.prepareToPlay (48000.0, 512);
        juce::AudioBuffer<float> block (2, 512);
        auto play = [&] (int blocks, int noteOn = -1, int noteOff = -1)
        {
            float peak = 0;
            for (int i = 0; i < blocks; ++i)
            {
                juce::MidiBuffer midi;
                if (i == 0 && noteOn >= 0) midi.addEvent (juce::MidiMessage::noteOn (1, noteOn, 1.0f), 100);
                if (i == 0 && noteOff >= 0) midi.addEvent (juce::MidiMessage::noteOff (1, noteOff), 0);
                p.processBlock (block, midi);
                peak = std::max (peak, block.getMagnitude (0, 512));
            }
            return peak;
        };
        auto set = [&p] (const char* id, float value) { auto* q = p.parameters.getParameter (id); q->setValueNotifyingHost (q->convertTo0to1 (value)); };
        auto ready = [&] { juce::Thread::sleep (150); return waitFor ([&] { return ! p.getSnapshot().busy; }) && (juce::Thread::sleep (60), true); };

        check (play (4, 60) == 0.0f, "silent with nothing loaded");
        p.loadFile (file);
        check (waitFor ([&] { return p.getSnapshot().source != nullptr; }) && ready(), "loads a file");
        const auto s = p.getSnapshot();
        check (s.source->analysis.keyRoot == 9 && s.source->analysis.isMinor && std::abs (s.sourceBpm - 90) < 0.2, "finds A minor, " + juce::String (s.sourceBpm, 1) + " BPM");
        check (play (10, 60) > 0.1f, "pad 1 makes sound");
        play (400);
        check (play (4) == 0.0f, "one-shot stops by itself");
        check (play (4, 59) == 0.0f && play (4, 76) == 0.0f, "notes outside the pads are ignored");

        set ("gate", 1);
        play (3, 60);
        play (10, -1, 60);
        check (play (4) == 0.0f, "hold-to-play stops on note off");
        set ("gate", 0);

        auto padBlocks = [&] { play (1, 60); int n = 1; while (p.getPadProgress (0) >= 0 && n < 5000) { play (1); ++n; } return n; };
        const int normal = padBlocks();
        set ("sync", 1);
        play (1);
        ready();
        const int synced = padBlocks();
        check (std::abs ((double) synced / normal - 0.75) < 0.06, "90 BPM sample at 120 BPM plays in " + juce::String ((double) synced / normal, 2) + " of the time");

        set ("pitch", 3);
        p.setStarts (evenChops (s.source->audio.getNumSamples(), 8));
        ready();
        juce::MemoryBlock saved;
        p.getStateInformation (saved);
        ChopLabProcessor restored;
        restored.setStateInformation (saved.getData(), (int) saved.getSize());
        juce::MemoryBlock savedEarly;
        restored.getStateInformation (savedEarly);
        check (waitFor ([&] { return restored.getSnapshot().source != nullptr; }), "reopens with the project");
        check (restored.getSnapshot().starts == p.getSnapshot().starts && restored.getSemitones() == 3.0, "chops and knobs are restored");

        // Change everything while playing, which is where races and crashes would show up.
        juce::Random random (1);
        const auto stop = juce::Time::getMillisecondCounter() + 4000;
        bool finite = true;
        while (juce::Time::getMillisecondCounter() < stop)
        {
            if (random.nextInt (40) == 0) set ("pitch", (float) random.nextInt (25) - 12);
            if (random.nextInt (60) == 0) playHead.bpm = 70 + random.nextInt (80);
            if (random.nextInt (90) == 0) p.setStarts (evenChops (s.source->audio.getNumSamples(), 1 + random.nextInt (16)));
            if (random.nextInt (200) == 0) p.loadFile (file);
            play (1, 60 + random.nextInt (16));
            for (int i = 0; i < 512; ++i) finite = finite && std::isfinite (block.getSample (0, i));
            juce::Thread::sleep (1);
        }
        check (finite, "survives four seconds of random changes");

        if (argc > 1)
        {
            set ("pitch", 3); set ("sync", 1); set ("base", 0);
            playHead.bpm = 120;
            p.loadFile (file);
            ready();
            play (200);
            ready();
            std::unique_ptr<juce::AudioProcessorEditor> editor (p.createEditor());
            auto save = [&] (const juce::String& name)
            {
                static_cast<ChopLabEditor&> (*editor).timerCallback();
                const auto image = editor->createComponentSnapshot (editor->getLocalBounds(), true, 2.0f);
                const auto png = juce::File::getCurrentWorkingDirectory().getChildFile (name);
                png.deleteFile();
                juce::FileOutputStream stream (png);
                juce::PNGImageFormat().writeImageToStream (image, stream);
            };
            play (8, 64);
            save (argv[1]);
            ChopLabProcessor empty;
            editor.reset (empty.createEditor());
            save (juce::String (argv[1]).replace (".png", "-empty.png"));
        }

        file.deleteFile();
        ChopLabProcessor orphan;
        orphan.setStateInformation (saved.getData(), (int) saved.getSize());
        waitFor ([&] { return orphan.getSnapshot().message.isNotEmpty() && ! orphan.getSnapshot().busy; });
        juce::MemoryBlock again;
        orphan.getStateInformation (again);
        check (orphan.getSnapshot().message.startsWith ("Can't find") && again == saved, "a missing file is reported and its settings are kept");
    }

    std::cout << (failures == 0 ? "All passed" : juce::String (failures) + " failed") << std::endl;
    return failures == 0 ? 0 : 1;
}
