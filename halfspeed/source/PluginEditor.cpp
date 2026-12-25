#include "PluginEditor.h"
#include <BinaryData.h>

namespace
{
    const juce::Colour ground { 0xff02050b }, dimLine { 0xff12455a }, label { 0xff7fc4d6 },
                       cyan { 0xff35e6ff }, orange { 0xffff7a1a }, white { 0xfff0fdff };

    constexpr int margin = 24, labelWidth = 76, rowHeight = 34, rowGap = 14, displayHeight = 236;
    constexpr float horizon = 0.38f; // how far down the display the floor begins

    // Neon: many faint strokes, each tighter than the last, then the bright line itself.
    void glow (juce::Graphics& g, const juce::Path& path, juce::Colour colour, float thickness, float strength = 1.0f)
    {
        g.setColour (colour.withAlpha (0.045f * strength));

        for (float extra = 14.0f; extra > 1.0f; extra -= 1.6f)
            g.strokePath (path, juce::PathStrokeType (thickness + extra, juce::PathStrokeType::curved,
                                                      juce::PathStrokeType::rounded));

        g.setColour (colour);
        g.strokePath (path, juce::PathStrokeType (thickness));
    }

    juce::Path line (juce::Point<float> a, juce::Point<float> b)
    {
        juce::Path p;
        p.startNewSubPath (a);
        p.lineTo (b);
        return p;
    }

    // A panel with two opposite corners cut off.
    juce::Path cutPanel (juce::Rectangle<float> r, float cut)
    {
        juce::Path p;
        p.startNewSubPath (r.getX() + cut, r.getY());
        p.lineTo (r.getTopRight());
        p.lineTo (r.getRight(), r.getBottom() - cut);
        p.lineTo (r.getRight() - cut, r.getBottom());
        p.lineTo (r.getBottomLeft());
        p.lineTo (r.getX(), r.getY() + cut);
        p.closeSubPath();
        return p;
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
    constexpr int gap = 2;
    const auto width = (getWidth() + gap) / (float) buttons.size();

    for (int i = 0; i < buttons.size(); ++i)
    {
        const auto left = juce::roundToInt (width * (float) i);
        buttons[i]->setBounds (left, 0, juce::roundToInt (width * (float) (i + 1)) - gap - left, getHeight());
    }
}

//==============================================================================
HalfspeedLook::HalfspeedLook()
    : typeface (juce::Typeface::createSystemTypefaceFor (BinaryData::OrbitronBold_ttf, BinaryData::OrbitronBold_ttfSize))
{
    setColour (juce::Slider::textBoxTextColourId, white);
    setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::backgroundColourId, ground);
    setColour (juce::TextEditor::focusedOutlineColourId, cyan);
}

juce::Font HalfspeedLook::font (float height) const
{
    return juce::Font (juce::FontOptions (typeface).withHeight (height));
}

void HalfspeedLook::drawButtonBackground (juce::Graphics& g, juce::Button& b, const juce::Colour&, bool over, bool)
{
    // Inset so the glow has room inside the button's own bounds.
    const auto shape = cutPanel (b.getLocalBounds().toFloat().reduced (4.0f), 7.0f);

    if (b.getToggleState())
    {
        g.setColour (orange.withAlpha (0.2f));
        g.fillPath (shape);
        glow (g, shape, orange, 1.5f);
    }
    else
    {
        g.setColour (cyan.withAlpha (over ? 0.14f : 0.04f));
        g.fillPath (shape);
        g.setColour (over ? cyan : dimLine);
        g.strokePath (shape, juce::PathStrokeType (1.0f));
    }

    if (b.hasKeyboardFocus (false))
    {
        g.setColour (white);
        g.strokePath (cutPanel (b.getLocalBounds().toFloat().reduced (1.0f), 8.0f), juce::PathStrokeType (1.0f));
    }
}

void HalfspeedLook::drawButtonText (juce::Graphics& g, juce::TextButton& b, bool, bool)
{
    g.setColour (b.getToggleState() ? white : label);
    g.setFont (font (13.0f));
    g.drawText (b.getButtonText().toUpperCase(), b.getLocalBounds(), juce::Justification::centred);
}

// A strip of lit cells, like a power meter.
void HalfspeedLook::drawLinearSlider (juce::Graphics& g, int x, int y, int width, int height, float position,
                                      float, float, juce::Slider::SliderStyle, juce::Slider&)
{
    constexpr int cells = 32;
    const auto pitch = (float) width / cells;
    const auto middle = (float) y + (float) height * 0.5f;

    for (int i = 0; i < cells; ++i)
    {
        const auto left = (float) x + pitch * (float) i;
        g.setColour (left + pitch * 0.5f <= position ? cyan.withAlpha (0.75f) : dimLine.withAlpha (0.45f));
        g.fillRect (left, middle - 4.0f, pitch - 2.0f, 8.0f);
    }

    glow (g, line ({ position, middle - 9.0f }, { position, middle + 9.0f }), white, 3.0f, 1.3f);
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
        slider->setTextBoxStyle (juce::Slider::TextBoxRight, false, 80, rowHeight);
    }

    fade.setDoubleClickReturnValue (true, 5.0);
    mix.setDoubleClickReturnValue (true, 100.0);

    setOpaque (true);
    setSize (560, displayHeight + margin * 2 + rowHeight * 4 + rowGap * 3);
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

// Maps a spot on the floor to the screen. across: 0 to 1, left to right.
// depth: 1 at the front edge, growing toward the horizon.
juce::Point<float> HalfspeedEditor::onFloor (float across, float depth) const
{
    const auto area = display.toFloat();
    const auto top = area.getY() + area.getHeight() * horizon;
    return { area.getCentreX() + (across - 0.5f) * area.getWidth() * 1.3f / depth,
             top + (area.getBottom() - top) / depth };
}

void HalfspeedEditor::drawBackdrop (juce::Graphics& g) const
{
    g.fillAll (ground);

    const auto area = display.toFloat();
    const auto top = area.getY() + area.getHeight() * horizon;

    {
        juce::Graphics::ScopedSaveState clip (g);
        g.reduceClipRegion (display);

        // Light spilling over the horizon.
        g.setGradientFill ({ cyan.withAlpha (0.0f), 0.0f, top - 60.0f, cyan.withAlpha (0.2f), 0.0f, top, false });
        g.fillRect (area.withTop (top - 60.0f).withBottom (top));
        g.setGradientFill ({ cyan.withAlpha (0.16f), 0.0f, top, cyan.withAlpha (0.0f), 0.0f, area.getBottom(), false });
        g.fillRect (area.withTop (top));

        // Lines running away from us fade out as they bunch up at the horizon.
        g.setGradientFill ({ cyan.withAlpha (0.0f), 0.0f, top + 2.0f, cyan.withAlpha (0.34f), 0.0f, area.getBottom(), false });

        for (int i = -90; i <= 100; ++i)
            g.drawLine ({ onFloor ((float) i * 0.1f, 1.0f), onFloor ((float) i * 0.1f, 40.0f) }, 1.0f);

        for (float depth = 1.0f; depth < 40.0f; depth += 0.4f)
        {
            const auto y = onFloor (0.5f, depth).y;
            g.setColour (cyan.withAlpha (0.5f / (depth + 0.4f)));
            g.drawLine (area.getX(), y, area.getRight(), y, 1.0f);
        }

        glow (g, line ({ area.getX(), top }, { area.getRight(), top }), cyan, 1.5f, 1.4f);
    }

    // The name as outlined neon tubing.
    juce::GlyphArrangement glyphs;
    glyphs.addFittedText (look.font (42.0f).withExtraKerningFactor (0.12f), "HALFSPEED",
                          area.getX(), area.getY() + 14.0f, area.getWidth(), 50.0f, juce::Justification::centred, 1);
    juce::Path name;
    glyphs.createPath (name);
    juce::DropShadow (cyan, 14, {}).drawForPath (g, name);
    g.setColour (ground);
    g.fillPath (name);
    g.setColour (cyan);
    g.strokePath (name, juce::PathStrokeType (1.4f));

    glow (g, line (area.getBottomLeft(), area.getBottomRight()), cyan, 1.0f, 0.7f);

    g.setColour (label);
    g.setFont (look.font (13.0f));
    auto labels = getLocalBounds().withTrimmedTop (displayHeight).reduced (margin).withWidth (labelWidth);

    for (const auto* text : { "SPEED", "CYCLE", "FADE", "MIX" })
    {
        g.drawText (text, labels.removeFromTop (rowHeight), juce::Justification::centredLeft);
        labels.removeFromTop (rowGap);
    }
}

// A light cycle and the wall of light behind it.
void HalfspeedEditor::drawRider (juce::Graphics& g, float progress, float depth, juce::Colour colour,
                                 const juce::String& name) const
{
    constexpr float startLine = 0.2f, finishLine = 0.83f, bikeLength = 68.0f;
    const auto start = onFloor (startLine, depth);
    const auto head = onFloor (startLine + (finishLine - startLine) * progress, depth);
    const auto scale = 1.45f / depth;
    const auto wall = 26.0f * scale;
    const auto finish = onFloor (finishLine, depth).translated (bikeLength * scale, 0.0f);

    // The finish: where the nose of a rider at normal speed ends up when the cycle completes.
    g.setColour (colour.withAlpha (0.55f));
    g.drawLine ({ finish, finish.translated (0.0f, -wall) }, 1.5f);

    const juce::Rectangle<float> trail (start.x, head.y - wall, head.x - start.x, wall);
    g.setGradientFill ({ colour.withAlpha (0.12f), start.x, 0.0f, colour.withAlpha (0.6f), head.x, 0.0f, false });
    g.fillRect (trail);
    g.setColour (colour.withAlpha (0.13f));
    g.fillRect (trail.withY (head.y).withHeight (wall * 0.45f)); // reflection
    glow (g, line (trail.getTopLeft(), trail.getTopRight()), colour, 1.5f);

    const auto at = [&] (float x, float y) { return head.translated (x * scale, y * scale); };
    // The rider and shell: a thin wedge slung between the axles.
    juce::Path body;
    body.startNewSubPath (at (10, -15));
    body.lineTo (at (17, -28));
    body.lineTo (at (29, -34));
    body.lineTo (at (40, -31));
    body.lineTo (at (58, -15));
    body.lineTo (at (46, -13));
    body.lineTo (at (38, -7));
    body.lineTo (at (28, -7));
    body.lineTo (at (22, -13));
    body.closeSubPath();
    g.setColour (colour.darker (2.5f));
    g.fillPath (body);
    glow (g, body, colour, 1.3f, 0.6f);

    juce::Path canopy;
    canopy.startNewSubPath (at (30, -30));
    canopy.lineTo (at (39, -28));
    canopy.lineTo (at (47, -20));
    canopy.lineTo (at (34, -22));
    canopy.closeSubPath();
    g.setColour (white.withAlpha (0.9f));
    g.fillPath (canopy);

    // Hubless wheels: thick rings of light.
    for (const auto x : { 13.0f, 55.0f })
    {
        juce::Path ring;
        ring.addEllipse (juce::Rectangle<float> (21.0f * scale, 21.0f * scale).withCentre (at (x, -12.0f)));
        g.setColour (ground);
        g.fillPath (ring);
        glow (g, ring, colour, 4.0f * scale, 0.8f);
        g.setColour (white);
        g.strokePath (ring, juce::PathStrokeType (1.0f));
    }

    g.setColour (colour);
    g.setFont (look.font (11.0f));
    g.drawText (name, juce::Rectangle<float> (start.x - 60.0f, start.y - wall, 52.0f, wall),
                juce::Justification::centredRight);
}

// Both riders leave together at the start of each cycle. Cyan is the input at normal
// speed and crosses the whole grid; orange is what you hear, and gets part of the way.
void HalfspeedEditor::paint (juce::Graphics& g)
{
    g.drawImage (backdrop, getLocalBounds().toFloat());

    const auto progress = halfspeed.cycleProgress.load();
    const auto choice = juce::roundToInt (halfspeed.parameters.getRawParameterValue ("speed")->load());

    g.reduceClipRegion (display);
    drawRider (g, progress, 2.0f, cyan, "IN");
    drawRider (g, progress * 0.5f / (float) (1 << choice), 1.25f, orange, "OUT");
}

void HalfspeedEditor::resized()
{
    display = getLocalBounds().removeFromTop (displayHeight);

    auto area = getLocalBounds().withTrimmedTop (displayHeight).reduced (margin);
    area.removeFromLeft (labelWidth);

    for (auto* row : std::initializer_list<juce::Component*> { &speed, &cycle, &fade, &mix })
    {
        row->setBounds (area.removeFromTop (rowHeight));
        area.removeFromTop (rowGap);
    }

    backdrop = juce::Image (juce::Image::RGB, getWidth() * 2, getHeight() * 2, true);
    juce::Graphics g (backdrop);
    g.addTransform (juce::AffineTransform::scale (2.0f));
    drawBackdrop (g);
}
