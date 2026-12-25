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
    juce::Font font (float height) const;
    juce::Font getLabelFont (juce::Label&) override { return font (13.0f); }
    void drawButtonBackground (juce::Graphics&, juce::Button&, const juce::Colour&, bool, bool) override;
    void drawButtonText (juce::Graphics&, juce::TextButton&, bool, bool) override;
    void drawLinearSlider (juce::Graphics&, int, int, int, int, float, float, float,
                           juce::Slider::SliderStyle, juce::Slider&) override;

private:
    juce::Typeface::Ptr typeface;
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
    juce::Point<float> onFloor (float across, float depth) const;
    void drawBackdrop (juce::Graphics&) const;
    void drawRider (juce::Graphics&, float progress, float depth, juce::Colour, const juce::String&) const;

    HalfspeedProcessor& halfspeed;
    HalfspeedLook look;
    ChoiceRow speed, cycle;
    juce::Slider fade, mix;
    juce::AudioProcessorValueTreeState::SliderAttachment fadeAttachment, mixAttachment;
    juce::Rectangle<int> display;
    juce::Image backdrop; // everything that doesn't move, drawn once

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (HalfspeedEditor)
};
