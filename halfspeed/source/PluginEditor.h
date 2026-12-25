#pragma once

#include "PluginProcessor.h"

// A row of buttons bound to a choice parameter.
class ChoiceRow final : public juce::Component
{
public:
    ChoiceRow (juce::AudioProcessorValueTreeState&, const juce::String& parameterID);
    void resized() override;

private:
    juce::RangedAudioParameter& parameter;
    juce::OwnedArray<juce::TextButton> buttons;
    juce::ParameterAttachment attachment;
};

class HalfspeedLook final : public juce::LookAndFeel_V4
{
public:
    HalfspeedLook();
    void drawButtonBackground (juce::Graphics&, juce::Button&, const juce::Colour&, bool, bool) override;
    void drawButtonText (juce::Graphics&, juce::TextButton&, bool, bool) override;
    void drawLinearSlider (juce::Graphics&, int, int, int, int, float, float, float,
                           juce::Slider::SliderStyle, juce::Slider&) override;
};

class HalfspeedEditor final : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit HalfspeedEditor (HalfspeedProcessor&);
    ~HalfspeedEditor() override;

    void paint (juce::Graphics&) override;
    void resized() override;

private:
    void timerCallback() override;

    HalfspeedProcessor& halfspeed;
    HalfspeedLook look;
    ChoiceRow speed, cycle;
    juce::Slider fade, mix;
    juce::AudioProcessorValueTreeState::SliderAttachment fadeAttachment, mixAttachment;
    juce::Rectangle<int> display;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (HalfspeedEditor)
};
