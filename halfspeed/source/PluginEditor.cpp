#include "PluginEditor.h"

namespace
{
    const juce::Colour ground { 0xff161616 }, panel { 0xff262626 }, quiet { 0xffa3a3a3 },
                       ink { 0xfff2f0ea }, accent { 0xffff5a36 };

    constexpr int margin = 24, labelWidth = 64, rowHeight = 32, rowGap = 12, displayHeight = 120;

    juce::Font font (float size, bool bold = false)
    {
        return juce::Font (juce::FontOptions (size, bold ? juce::Font::bold : juce::Font::plain));
    }
}

//==============================================================================
ChoiceRow::ChoiceRow (juce::AudioProcessorValueTreeState& state, const juce::String& parameterID)
    : parameter (*state.getParameter (parameterID)),
      attachment (parameter, [this] (float value)
      {
          for (int i = 0; i < buttons.size(); ++i)
              buttons[i]->setToggleState (i == juce::roundToInt (value), juce::dontSendNotification);
      })
{
    const auto names = parameter.getAllValueStrings();

    for (int i = 0; i < names.size(); ++i)
    {
        auto* button = buttons.add (new juce::TextButton (names[i]));
        button->setTitle (parameter.getName (64) + " " + names[i]);
        button->onClick = [this, i] { attachment.setValueAsCompleteGesture ((float) i); };
        addAndMakeVisible (button);
    }

    attachment.sendInitialUpdate();
}

void ChoiceRow::resized()
{
    constexpr int gap = 4;
    const auto width = (getWidth() + gap) / (float) buttons.size();

    for (int i = 0; i < buttons.size(); ++i)
    {
        const auto left = juce::roundToInt (width * (float) i);
        buttons[i]->setBounds (left, 0, juce::roundToInt (width * (float) (i + 1)) - gap - left, getHeight());
    }
}

//==============================================================================
HalfspeedLook::HalfspeedLook()
{
    setColour (juce::Slider::textBoxTextColourId, ink);
    setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::backgroundColourId, panel);
    setColour (juce::TextEditor::focusedOutlineColourId, accent);
}

void HalfspeedLook::drawButtonBackground (juce::Graphics& g, juce::Button& b, const juce::Colour&, bool over, bool)
{
    g.setColour (b.getToggleState() ? accent : over ? panel.brighter (0.1f) : panel);
    g.fillRoundedRectangle (b.getLocalBounds().toFloat(), 4.0f);

    if (b.hasKeyboardFocus (false))
    {
        g.setColour (ink);
        g.drawRoundedRectangle (b.getLocalBounds().toFloat().reduced (1.0f), 4.0f, 1.5f);
    }
}

void HalfspeedLook::drawButtonText (juce::Graphics& g, juce::TextButton& b, bool, bool)
{
    g.setColour (b.getToggleState() ? ground : ink);
    g.setFont (font (14.0f, b.getToggleState()));
    g.drawText (b.getButtonText(), b.getLocalBounds(), juce::Justification::centred);
}

void HalfspeedLook::drawLinearSlider (juce::Graphics& g, int x, int y, int width, int height, float position,
                                      float, float, juce::Slider::SliderStyle, juce::Slider&)
{
    const auto middle = (float) y + (float) height * 0.5f;
    g.setColour (panel);
    g.fillRoundedRectangle ((float) x, middle - 2.0f, (float) width, 4.0f, 2.0f);
    g.setColour (accent);
    g.fillRoundedRectangle ((float) x, middle - 2.0f, position - (float) x, 4.0f, 2.0f);
    g.setColour (ink);
    g.fillEllipse (position - 7.0f, middle - 7.0f, 14.0f, 14.0f);
}

//==============================================================================
HalfspeedEditor::HalfspeedEditor (HalfspeedProcessor& p)
    : AudioProcessorEditor (p),
      halfspeed (p),
      speed (p.parameters, "speed"),
      cycle (p.parameters, "cycle"),
      fadeAttachment (p.parameters, "fade", fade),
      mixAttachment (p.parameters, "mix", mix)
{
    setLookAndFeel (&look);

    addAndMakeVisible (speed);
    addAndMakeVisible (cycle);

    fade.setTextValueSuffix (" ms");
    fade.setTitle ("Fade");
    mix.setTextValueSuffix (" %");
    mix.setTitle ("Mix");

    for (auto* slider : { &fade, &mix })
    {
        addAndMakeVisible (slider); // first, so the value box is created with our colours
        slider->setSliderStyle (juce::Slider::LinearHorizontal);
        slider->setTextBoxStyle (juce::Slider::TextBoxRight, false, 72, rowHeight);
    }

    fade.setDoubleClickReturnValue (true, 5.0);
    mix.setDoubleClickReturnValue (true, 100.0);

    setSize (480, margin * 3 + displayHeight + rowHeight * 4 + rowGap * 3);
    startTimerHz (30);
}

HalfspeedEditor::~HalfspeedEditor()
{
    setLookAndFeel (nullptr);
}

void HalfspeedEditor::timerCallback()
{
    repaint (display);
}

// Time runs left to right across one cycle. The dim diagonal is the input at normal
// speed; the bright one is what you hear, and how much of the cycle it gets through.
void HalfspeedEditor::paint (juce::Graphics& g)
{
    g.fillAll (ground);

    const auto area = display.toFloat();
    const auto progress = halfspeed.cycleProgress.load();
    const auto rate = 0.5f / (float) (1 << juce::roundToInt (halfspeed.parameters.getRawParameterValue ("speed")->load()));
    const auto x = area.getX() + area.getWidth() * progress;

    g.setColour (panel);
    g.fillRoundedRectangle (area, 4.0f);

    g.setColour (quiet.withAlpha (0.5f));
    g.drawLine ({ area.getBottomLeft(), area.getTopRight() }, 1.0f);

    g.setColour (accent.withAlpha (0.35f));
    g.drawLine ({ area.getBottomLeft(), { area.getRight(), area.getBottom() - area.getHeight() * rate } }, 2.0f);

    const juce::Point<float> head { x, area.getBottom() - area.getHeight() * rate * progress };
    g.setColour (accent);
    g.drawLine ({ area.getBottomLeft(), head }, 3.0f);
    g.fillEllipse (juce::Rectangle<float> (10.0f, 10.0f).withCentre (head));

    g.setColour (ink);
    g.setFont (font (16.0f, true));
    g.drawText ("Halfspeed", display.reduced (12, 10), juce::Justification::topLeft);

    g.setColour (quiet);
    g.setFont (font (14.0f));
    auto labels = getLocalBounds().reduced (margin).withTrimmedTop (displayHeight + margin).withWidth (labelWidth);

    for (const auto* name : { "Speed", "Cycle", "Fade", "Mix" })
    {
        g.drawText (name, labels.removeFromTop (rowHeight), juce::Justification::centredLeft);
        labels.removeFromTop (rowGap);
    }
}

void HalfspeedEditor::resized()
{
    auto area = getLocalBounds().reduced (margin);
    display = area.removeFromTop (displayHeight);
    area.removeFromTop (margin);
    area.removeFromLeft (labelWidth);

    for (auto* row : std::initializer_list<juce::Component*> { &speed, &cycle, &fade, &mix })
    {
        row->setBounds (area.removeFromTop (rowHeight));
        area.removeFromTop (rowGap);
    }
}
