#pragma once
#include "PluginProcessor.h"
#include <juce_audio_utils/juce_audio_utils.h>

// Every colour in the interface. Change these to re-skin the plugin.
namespace theme
{
    const juce::Colour body   { 0xffd5d8d2 };
    const juce::Colour panel  { 0xffe4e6e1 };
    const juce::Colour ink    { 0xff1d2422 };
    const juce::Colour quiet  { 0xff56605c };
    const juce::Colour line   { 0xffb3b9b2 };
    const juce::Colour screen { 0xff17201e };
    const juce::Colour wave   { 0xffa9c9bd };
    const juce::Colour accent { 0xffff6b35 };
}

class Look final : public juce::LookAndFeel_V4
{
public:
    Look();
    void drawRotarySlider (juce::Graphics&, int x, int y, int w, int h, float pos, float start, float end, juce::Slider&) override;
    void drawButtonBackground (juce::Graphics&, juce::Button&, const juce::Colour&, bool over, bool down) override;
    void drawToggleButton (juce::Graphics&, juce::ToggleButton&, bool over, bool down) override;
    juce::Font getTextButtonFont (juce::TextButton&, int) override;
    juce::Font getComboBoxFont (juce::ComboBox&) override;
};

// The sample, its chop markers and the playheads.
class WaveView final : public juce::Component
{
public:
    explicit WaveView (ChopLabProcessor& p) : processor (p) {}

    void update (const ChopLabProcessor::Snapshot&);
    void setDropHighlight (bool on)    { dropHighlight = on; repaint(); }
    std::function<void()> onBrowse;

    void paint (juce::Graphics&) override;
    void resized() override            { rebuildWave(); }
    void mouseMove (const juce::MouseEvent&) override;
    void mouseDown (const juce::MouseEvent&) override;
    void mouseDrag (const juce::MouseEvent&) override;
    void mouseUp (const juce::MouseEvent&) override;
    void mouseDoubleClick (const juce::MouseEvent&) override;

private:
    int length() const                 { return snapshot.source != nullptr ? snapshot.source->audio.getNumSamples() : 0; }
    float xFor (int sample) const      { return (float) getWidth() * (float) sample / (float) juce::jmax (1, length()); }
    int sampleFor (float x) const      { return (int) (juce::jlimit (0.0f, 1.0f, x / (float) getWidth()) * (float) length()); }
    int markerNear (float x) const;
    int chopAt (float x) const;
    void rebuildWave();

    ChopLabProcessor& processor;
    ChopLabProcessor::Snapshot snapshot;
    std::vector<float> columns;
    int dragging = -1, playing = -1;
    bool dropHighlight = false;
};

class PadButton final : public juce::Component
{
public:
    PadButton (ChopLabProcessor& p, int i) : processor (p), index (i) {}
    void update (bool isLoaded, float newProgress, const juce::String& newNote);
    void paint (juce::Graphics&) override;
    void mouseDown (const juce::MouseEvent&) override  { processor.padDown (index); }
    void mouseUp (const juce::MouseEvent&) override    { processor.padUp (index); }

private:
    ChopLabProcessor& processor;
    const int index;
    bool loaded = false;
    float progress = -1.0f;
    juce::String note;
};

class ChopLabEditor final : public juce::AudioProcessorEditor,
                            public juce::FileDragAndDropTarget,
                            private juce::Timer
{
public:
    explicit ChopLabEditor (ChopLabProcessor&);
    ~ChopLabEditor() override;

    void paint (juce::Graphics&) override;
    void resized() override;
    bool isInterestedInFileDrag (const juce::StringArray&) override;
    void fileDragEnter (const juce::StringArray&, int, int) override  { wave.setDropHighlight (true); }
    void fileDragExit (const juce::StringArray&) override             { wave.setDropHighlight (false); }
    void filesDropped (const juce::StringArray&, int, int) override;
    void timerCallback() override;

private:
    using Attachments = juce::AudioProcessorValueTreeState;

    struct Knob
    {
        juce::Slider slider;
        juce::Label label;
        std::unique_ptr<Attachments::SliderAttachment> attachment;
    };

    void browse();
    void matchKey (int targetRoot);

    ChopLabProcessor& plugin;
    Look look;
    ChopLabProcessor::Snapshot snapshot;

    WaveView wave { plugin };
    std::vector<std::unique_ptr<PadButton>> pads;
    std::vector<std::unique_ptr<Knob>> knobs;

    juce::TextButton load { "Load sample" }, halve { "/2" }, twice { "x2" }, byHits { "Chop by hits" }, evenly { "Chop evenly" };
    juce::ToggleButton sync { "Follow Logic's tempo" }, gate { "Hold to play" }, mono { "One at a time" };
    juce::ComboBox keyBox, baseBox;
    juce::Label bpm;
    std::unique_ptr<Attachments::ButtonAttachment> syncAttachment, gateAttachment, monoAttachment;
    std::unique_ptr<Attachments::ComboBoxAttachment> baseAttachment;
    std::unique_ptr<juce::FileChooser> chooser;

    juce::Rectangle<int> readoutArea, keyArea, tempoArea;
    juce::String keyText, keyDetail, tempoDetail;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (ChopLabEditor)
};
