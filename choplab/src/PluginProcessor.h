#pragma once
#include "Analysis.h"
#include "Kit.h"
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_audio_formats/juce_audio_formats.h>
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_dsp/juce_dsp.h>
#include <array>
#include <atomic>
#include <mutex>

constexpr int numPads = 16;

// A loaded file and what was found in it. Immutable once loaded.
struct Source
{
    juce::File file;
    juce::AudioBuffer<float> audio;
    double sampleRate = 44100.0;
    Analysis analysis;
};

class ChopLabProcessor final : public juce::AudioProcessor,
                               private juce::Thread
{
public:
    ChopLabProcessor();
    ~ChopLabProcessor() override;

    //== For the editor ============================================================
    void loadFile (const juce::File&);

    struct Snapshot
    {
        std::shared_ptr<const Source> source;
        std::vector<int> starts;
        double sourceBpm = 0.0;
        juce::String message;       // empty when there is nothing to report
        bool busy = false;
        int revision = 0;           // goes up whenever the source or the chops change
    };
    Snapshot getSnapshot() const;

    void setStarts (std::vector<int>);
    void setSourceBpm (double);

    double getHostBpm() const               { return hostBpm; }
    double getSemitones() const;
    double getSpeed() const;
    int getFirstNote() const;

    void padDown (int pad);                 // clicking a pad on screen
    void padUp (int pad);
    float getPadProgress (int pad) const    { return progress[(size_t) pad]; }  // 0..1, or -1 when silent

    juce::AudioProcessorValueTreeState parameters;

    //== juce::AudioProcessor ======================================================
    void prepareToPlay (double, int) override;
    void releaseResources() override {}
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;
    bool isBusesLayoutSupported (const BusesLayout&) const override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override                     { return true; }
    const juce::String getName() const override         { return "ChopLab"; }
    bool acceptsMidi() const override                   { return true; }
    bool producesMidi() const override                  { return false; }
    double getTailLengthSeconds() const override        { return 0.0; }
    int getNumPrograms() override                       { return 1; }
    int getCurrentProgram() override                    { return 0; }
    void setCurrentProgram (int) override               {}
    const juce::String getProgramName (int) override    { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

private:
    struct Voice
    {
        std::shared_ptr<const Kit> kit;     // keeps its audio alive even if a new kit arrives mid-note
        int pad = -1, position = 0;
        juce::uint32 age = 0;
        float velocity = 0.0f;
        float choke = 1.0f, chokeStep = 0.0f;
        juce::ADSR envelope;
        bool active() const { return pad >= 0; }
        void stop() { pad = -1; }
    };

    struct LoadRequest
    {
        juce::File file;
        std::vector<int> starts;            // empty = work them out
        double bpm = -1.0;                  // negative = work it out
    };

    void run() override;                    // loading, analysis and rendering all happen here
    void performLoad (const LoadRequest&);
    RenderSpec currentSpec() const;
    void publish (std::shared_ptr<const Kit>);
    void setMessage (const juce::String&, bool isBusy);

    void handleMidi (const juce::MidiMessage&);
    void renderVoices (juce::AudioBuffer<float>&, int start, int count);

    float param (const char* id) const      { return parameters.getRawParameterValue (id)->load(); }

    juce::AudioFormatManager formats;

    mutable std::mutex stateLock;           // guards the members below; never taken on the audio thread
    Snapshot state;
    std::unique_ptr<LoadRequest> pendingLoad;
    juce::File missingFile;                 // remembered so saving a project doesn't lose the path

    juce::SpinLock kitLock;                 // held only while swapping a pointer
    std::shared_ptr<const Kit> latestKit;
    std::vector<std::shared_ptr<const Kit>> kitsInUse;  // worker thread frees old kits, never the audio thread

    std::shared_ptr<const Kit> audioKit;
    std::array<Voice, 24> voices;
    juce::uint32 voiceCounter = 0;
    juce::dsp::StateVariableTPTFilter<float> filter;
    juce::SmoothedValue<float> gain;
    juce::MidiMessageCollector uiMidi;

    std::array<std::atomic<float>, numPads> progress;
    std::atomic<double> hostBpm { 0.0 }, outputSampleRate { 44100.0 };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (ChopLabProcessor)
};
