#include "PluginEditor.h"

static juce::Font font (float size, bool bold = false)
{
    return juce::Font (juce::FontOptions (size, bold ? juce::Font::bold : juce::Font::plain));
}

//==============================================================================
Look::Look()
{
    using namespace juce;
    setColour (Slider::textBoxTextColourId, theme::ink);
    setColour (Slider::textBoxOutlineColourId, Colours::transparentBlack);
    setColour (Slider::textBoxBackgroundColourId, Colours::transparentBlack);
    setColour (Slider::textBoxHighlightColourId, theme::accent.withAlpha (0.4f));
    setColour (Label::textColourId, theme::ink);
    setColour (Label::textWhenEditingColourId, theme::ink);
    setColour (TextEditor::textColourId, theme::ink);
    setColour (TextEditor::highlightColourId, theme::accent.withAlpha (0.4f));
    setColour (TextEditor::highlightedTextColourId, theme::ink);
    setColour (CaretComponent::caretColourId, theme::ink);
    setColour (TextButton::textColourOffId, theme::ink);
    setColour (TextButton::textColourOnId, theme::ink);
    setColour (ToggleButton::textColourId, theme::ink);
    setColour (ComboBox::backgroundColourId, theme::panel);
    setColour (ComboBox::outlineColourId, theme::line);
    setColour (ComboBox::textColourId, theme::ink);
    setColour (ComboBox::arrowColourId, theme::ink);
    setColour (PopupMenu::backgroundColourId, theme::panel);
    setColour (PopupMenu::textColourId, theme::ink);
    setColour (PopupMenu::highlightedBackgroundColourId, theme::ink);
    setColour (PopupMenu::highlightedTextColourId, theme::panel);
}

juce::Font Look::getTextButtonFont (juce::TextButton&, int)  { return font (14.0f); }
juce::Font Look::getComboBoxFont (juce::ComboBox&)           { return font (14.0f); }

void Look::drawRotarySlider (juce::Graphics& g, int x, int y, int w, int h, float pos, float start, float end, juce::Slider& s)
{
    const auto area = juce::Rectangle<int> (x, y, w, h).toFloat();
    const float radius = juce::jmin (area.getWidth(), area.getHeight()) * 0.5f - 3.0f;
    const auto centre = area.getCentre();
    const float angle = start + pos * (end - start);

    // Fill from zero for controls that go both ways, otherwise from the left.
    const bool bipolar = s.getMinimum() < 0.0 && s.getMaximum() > 0.0;
    const float origin = bipolar ? start + (float) s.valueToProportionOfLength (0.0) * (end - start) : start;

    juce::Path track, value;
    track.addCentredArc (centre.x, centre.y, radius, radius, 0.0f, start, end, true);
    value.addCentredArc (centre.x, centre.y, radius, radius, 0.0f, juce::jmin (origin, angle), juce::jmax (origin, angle), true);
    g.setColour (theme::line);
    g.strokePath (track, juce::PathStrokeType (3.0f));
    g.setColour (s.isEnabled() ? theme::accent : theme::line);
    g.strokePath (value, juce::PathStrokeType (3.0f));

    g.setColour (s.isEnabled() ? theme::ink : theme::quiet.withAlpha (0.5f));
    g.fillEllipse (juce::Rectangle<float> (radius * 1.5f, radius * 1.5f).withCentre (centre));
    g.setColour (theme::panel);
    g.drawLine ({ centre.getPointOnCircumference (radius * 0.35f, angle), centre.getPointOnCircumference (radius * 0.68f, angle) }, 2.5f);
}

void Look::drawButtonBackground (juce::Graphics& g, juce::Button& b, const juce::Colour&, bool over, bool down)
{
    const auto area = b.getLocalBounds().toFloat().reduced (0.5f);
    g.setColour (down ? theme::line : over ? theme::panel.brighter (0.5f) : theme::panel);
    g.fillRoundedRectangle (area, 3.0f);
    g.setColour (theme::line);
    g.drawRoundedRectangle (area, 3.0f, 1.0f);
}

void Look::drawToggleButton (juce::Graphics& g, juce::ToggleButton& b, bool over, bool)
{
    auto area = b.getLocalBounds().toFloat();
    auto box = area.removeFromLeft (30.0f).withSizeKeepingCentre (28.0f, 16.0f);
    g.setColour (b.getToggleState() ? theme::accent : over ? theme::quiet : theme::line.darker (0.15f));
    g.fillRoundedRectangle (box, 8.0f);
    g.setColour (theme::panel);
    g.fillEllipse (juce::Rectangle<float> (12.0f, 12.0f).withCentre ({ b.getToggleState() ? box.getRight() - 8.0f : box.getX() + 8.0f, box.getCentreY() }));
    g.setColour (theme::ink);
    g.setFont (font (14.0f));
    g.drawText (b.getButtonText(), area.withTrimmedLeft (8.0f), juce::Justification::centredLeft);
}

//==============================================================================
void WaveView::update (const ChopLabProcessor::Snapshot& s)
{
    const bool newSource = s.source != snapshot.source;
    const auto keep = snapshot.starts;
    snapshot = s;
    if (dragging >= 0 && ! newSource)
        snapshot.starts = keep;     // don't fight the mouse
    if (newSource)
    {
        dragging = -1;
        rebuildWave();
    }
    repaint();
}

void WaveView::rebuildWave()
{
    columns.assign ((size_t) juce::jmax (0, getWidth() / 2), 0.0f);
    if (snapshot.source == nullptr || columns.empty())
        return;

    const auto& audio = snapshot.source->audio;
    float peak = 1.0e-4f;
    for (size_t i = 0; i < columns.size(); ++i)
    {
        const int from = (int) ((juce::int64) length() * (juce::int64) i / (juce::int64) columns.size());
        const int to = (int) ((juce::int64) length() * (juce::int64) (i + 1) / (juce::int64) columns.size());
        columns[i] = audio.getMagnitude (from, juce::jmax (1, to - from));
        peak = juce::jmax (peak, columns[i]);
    }
    for (auto& c : columns) c /= peak;
}

int WaveView::markerNear (float x) const
{
    // The first marker is the start of the sample, but can still be dragged to trim it.
    int best = -1;
    float distance = 6.0f;
    for (size_t i = 0; i < snapshot.starts.size(); ++i)
        if (const float d = std::abs (xFor (snapshot.starts[i]) - x); d < distance) { distance = d; best = (int) i; }
    return best;
}

int WaveView::chopAt (float x) const
{
    int found = -1;
    for (size_t i = 0; i < snapshot.starts.size(); ++i)
        if (xFor (snapshot.starts[i]) <= x) found = (int) i;
    return found;
}

void WaveView::paint (juce::Graphics& g)
{
    const auto area = getLocalBounds().toFloat();
    g.setColour (theme::screen);
    g.fillRoundedRectangle (area, 4.0f);

    if (snapshot.source == nullptr)
    {
        g.setColour (theme::wave);
        g.setFont (font (20.0f));
        const bool hasMessage = snapshot.message.isNotEmpty();
        g.drawText (hasMessage ? snapshot.message : "Drop a sample here", getLocalBounds().withTrimmedBottom (26), juce::Justification::centred);
        if (! snapshot.busy)
        {
            g.setFont (font (14.0f));
            g.setColour (theme::wave.withAlpha (0.7f));
            g.drawText ("or click to choose a file", getLocalBounds().withTrimmedTop (26), juce::Justification::centred);
        }
    }
    else
    {
        const float middle = area.getCentreY() + 8.0f, reach = area.getHeight() * 0.5f - 22.0f;
        for (size_t i = 0; i < columns.size(); ++i)
        {
            const float x = (float) i * 2.0f;
            const int pad = chopAt (x);
            const bool live = pad >= 0 && pad < numPads && processor.getPadProgress (pad) >= 0.0f;
            g.setColour (pad < 0 ? theme::wave.withAlpha (0.25f) : live ? theme::accent : theme::wave);
            const float h = juce::jmax (0.5f, columns[i] * reach);
            g.fillRect (x, middle - h, 1.4f, h * 2.0f);
        }

        g.setFont (font (12.0f, true));
        for (size_t i = 0; i < snapshot.starts.size(); ++i)
        {
            const float x = xFor (snapshot.starts[i]);
            const float next = i + 1 < snapshot.starts.size() ? xFor (snapshot.starts[i + 1]) : area.getWidth();
            g.setColour ((int) i == dragging ? theme::accent : theme::panel.withAlpha (0.55f));
            g.fillRect (x, 0.0f, 1.0f, area.getHeight());
            if (next - x > 16.0f)
            {
                g.setColour (theme::panel);
                g.drawText (juce::String (i + 1), juce::Rectangle<float> (x + 4.0f, 4.0f, 20.0f, 14.0f), juce::Justification::centredLeft);
            }
            if (const float p = processor.getPadProgress ((int) i); p >= 0.0f)
            {
                g.setColour (theme::panel);
                g.fillRect (x + (next - x) * p, 18.0f, 2.0f, area.getHeight() - 18.0f);
            }
        }
    }

    if (dropHighlight)
    {
        g.setColour (theme::accent);
        g.drawRoundedRectangle (area.reduced (1.5f), 4.0f, 3.0f);
    }
}

void WaveView::mouseMove (const juce::MouseEvent& e)
{
    setMouseCursor (snapshot.source == nullptr ? juce::MouseCursor::PointingHandCursor
                    : markerNear (e.position.x) >= 0 ? juce::MouseCursor::LeftRightResizeCursor
                                                     : juce::MouseCursor::NormalCursor);
}

void WaveView::mouseDown (const juce::MouseEvent& e)
{
    if (snapshot.source == nullptr)
    {
        if (onBrowse != nullptr) onBrowse();
        return;
    }
    const int marker = markerNear (e.position.x);
    if (marker >= 0 && (e.mods.isAltDown() || e.mods.isPopupMenu()))
    {
        if (snapshot.starts.size() > 1)
        {
            snapshot.starts.erase (snapshot.starts.begin() + marker);
            processor.setStarts (snapshot.starts);
        }
        return;
    }
    dragging = marker;
    if (dragging < 0 && (playing = chopAt (e.position.x)) >= 0)
        processor.padDown (playing);
}

void WaveView::mouseDrag (const juce::MouseEvent& e)
{
    if (dragging < 0 || dragging >= (int) snapshot.starts.size())
        return;
    const int gap = juce::jmax (1, length() / 1000);
    const auto i = (size_t) dragging;
    const int low = i == 0 ? 0 : snapshot.starts[i - 1] + gap;
    const int high = (i + 1 < snapshot.starts.size() ? snapshot.starts[i + 1] : length()) - gap;
    if (low <= high)
        snapshot.starts[i] = juce::jlimit (low, high, sampleFor (e.position.x));
    repaint();
}

void WaveView::mouseUp (const juce::MouseEvent&)
{
    if (dragging >= 0) processor.setStarts (snapshot.starts);
    if (playing >= 0)  processor.padUp (playing);
    dragging = playing = -1;
}

void WaveView::mouseDoubleClick (const juce::MouseEvent& e)
{
    if (snapshot.source == nullptr || (int) snapshot.starts.size() >= numPads || markerNear (e.position.x) >= 0)
        return;
    snapshot.starts.push_back (sampleFor (e.position.x));
    processor.setStarts (snapshot.starts);
}

//==============================================================================
void PadButton::update (bool isLoaded, float newProgress, const juce::String& newNote)
{
    if (isLoaded == loaded && juce::exactlyEqual (newProgress, progress) && newNote == note)
        return;
    loaded = isLoaded;
    progress = newProgress;
    note = newNote;
    repaint();
}

void PadButton::paint (juce::Graphics& g)
{
    const auto area = getLocalBounds().toFloat().reduced (0.5f);
    const bool live = progress >= 0.0f;
    g.setColour (live ? theme::accent : loaded ? theme::ink : theme::line.withAlpha (0.5f));
    g.fillRoundedRectangle (area, 5.0f);
    g.setColour (live ? theme::ink : loaded ? theme::panel : theme::quiet);
    g.setFont (font (19.0f, true));
    g.drawText (juce::String (index + 1), getLocalBounds().reduced (10, 7), juce::Justification::topLeft);
    g.setFont (font (13.0f));
    g.drawText (note, getLocalBounds().reduced (10, 7), juce::Justification::bottomRight);
}

//==============================================================================
ChopLabEditor::ChopLabEditor (ChopLabProcessor& p) : AudioProcessorEditor (p), plugin (p)
{
    setLookAndFeel (&look);

    wave.onBrowse = [this] { browse(); };
    addAndMakeVisible (wave);

    for (int i = 0; i < numPads; ++i)
        addAndMakeVisible (*pads.emplace_back (std::make_unique<PadButton> (plugin, i)));

    for (auto* id : { "pitch", "fine", "speed", "attack", "release", "cutoff", "gain" })
    {
        auto& knob = *knobs.emplace_back (std::make_unique<Knob>());
        auto* parameter = plugin.parameters.getParameter (id);
        knob.slider.setSliderStyle (juce::Slider::RotaryHorizontalVerticalDrag);
        knob.slider.setTextBoxStyle (juce::Slider::TextBoxBelow, false, 80, 18);
        knob.slider.setTextValueSuffix (juce::String (id) == "pitch" ? " st" : " " + parameter->getLabel());
        knob.slider.setTitle (parameter->getName (32));
        knob.label.setText (parameter->getName (32), juce::dontSendNotification);
        knob.label.setFont (font (14.0f));
        knob.label.setJustificationType (juce::Justification::centred);
        knob.attachment = std::make_unique<Attachments::SliderAttachment> (plugin.parameters, id, knob.slider);
        knob.slider.setDoubleClickReturnValue (true, parameter->convertFrom0to1 (parameter->getDefaultValue()));
        addAndMakeVisible (knob.slider);
        addAndMakeVisible (knob.label);
    }

    for (auto* b : { &load, &halve, &twice, &byHits, &evenly }) addAndMakeVisible (b);
    for (auto* b : { &sync, &gate, &mono }) addAndMakeVisible (b);

    load.onClick = [this] { browse(); };
    halve.onClick = [this] { plugin.setSourceBpm (snapshot.sourceBpm / 2.0); };
    twice.onClick = [this] { plugin.setSourceBpm (snapshot.sourceBpm * 2.0); };
    byHits.onClick = [this]
    {
        if (snapshot.source != nullptr)
            plugin.setStarts (chopsFromOnsets (snapshot.source->analysis, snapshot.source->audio.getNumSamples(), numPads));
    };
    evenly.onClick = [this]
    {
        if (snapshot.source != nullptr)
            plugin.setStarts (evenChops (snapshot.source->audio.getNumSamples(), numPads));
    };

    bpm.setFont (font (26.0f, true));
    bpm.setEditable (true);
    bpm.setTitle ("Sample tempo");
    bpm.setTooltip ("Click to type the sample's tempo");
    bpm.setBorderSize ({ 0, 0, 0, 0 });
    bpm.onTextChange = [this] { plugin.setSourceBpm (bpm.getText().getDoubleValue()); };
    addAndMakeVisible (bpm);

    keyBox.setTextWhenNothingSelected ("Shift to key");
    keyBox.setTitle ("Shift to key");
    keyBox.onChange = [this] { if (keyBox.getSelectedId() > 0) matchKey (keyBox.getSelectedId() - 1); };
    addAndMakeVisible (keyBox);

    baseBox.addItemList (plugin.parameters.getParameter ("base")->getAllValueStrings(), 1);
    baseBox.setTitle ("First pad note");
    addAndMakeVisible (baseBox);

    syncAttachment = std::make_unique<Attachments::ButtonAttachment> (plugin.parameters, "sync", sync);
    gateAttachment = std::make_unique<Attachments::ButtonAttachment> (plugin.parameters, "gate", gate);
    monoAttachment = std::make_unique<Attachments::ButtonAttachment> (plugin.parameters, "mono", mono);
    baseAttachment = std::make_unique<Attachments::ComboBoxAttachment> (plugin.parameters, "base", baseBox);

    sendLookAndFeelChange();
    setSize (920, 610);
    timerCallback();
    startTimerHz (30);
}

ChopLabEditor::~ChopLabEditor()
{
    setLookAndFeel (nullptr);
}

void ChopLabEditor::browse()
{
    chooser = std::make_unique<juce::FileChooser> ("Choose a sample", juce::File::getSpecialLocation (juce::File::userMusicDirectory),
                                                   "*.wav;*.aif;*.aiff;*.mp3;*.m4a;*.flac;*.caf");
    chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
                          [this] (const juce::FileChooser& c) { if (c.getResult().existsAsFile()) plugin.loadFile (c.getResult()); });
}

bool ChopLabEditor::isInterestedInFileDrag (const juce::StringArray& files)
{
    return files.size() == 1 && juce::File (files[0]).hasFileExtension ("wav;aif;aiff;mp3;m4a;flac;caf");
}

void ChopLabEditor::filesDropped (const juce::StringArray& files, int, int)
{
    wave.setDropHighlight (false);
    plugin.loadFile (juce::File (files[0]));
}

void ChopLabEditor::matchKey (int targetRoot)
{
    if (snapshot.source == nullptr || snapshot.source->analysis.keyRoot < 0)
        return;
    const auto& analysis = snapshot.source->analysis;
    int shift = (targetRoot - analysis.keyRoot + 12) % 12;
    if (shift > 6) shift -= 12;     // take the shorter way round

    auto set = [this] (const char* id, float value)
    {
        auto* parameter = plugin.parameters.getParameter (id);
        parameter->beginChangeGesture();
        parameter->setValueNotifyingHost (parameter->convertTo0to1 (value));
        parameter->endChangeGesture();
    };
    set ("pitch", (float) shift);
    set ("fine", -std::round (analysis.tuningCents));   // also pull it onto concert pitch
}

void ChopLabEditor::timerCallback()
{
    snapshot = plugin.getSnapshot();
    wave.update (snapshot);

    const int firstNote = plugin.getFirstNote();
    for (int i = 0; i < numPads; ++i)
        pads[(size_t) i]->update (i < (int) snapshot.starts.size() && snapshot.source != nullptr, plugin.getPadProgress (i),
                                  noteName (firstNote + i) + juce::String ((firstNote + i) / 12 - 2));  // Logic calls note 60 C3

    const bool loaded = snapshot.source != nullptr;
    const int keyRoot = loaded ? snapshot.source->analysis.keyRoot : -1;
    const int semitones = (int) plugin.parameters.getRawParameterValue ("pitch")->load();
    const bool isMinor = loaded && snapshot.source->analysis.isMinor;
    const auto mode = juce::String (isMinor ? " minor" : " major");

    juce::String newKey = "--", newKeyDetail, newTempoDetail;
    if (keyRoot >= 0)
    {
        newKey = noteName (keyRoot + semitones) + mode;
        const int cents = juce::roundToInt (snapshot.source->analysis.tuningCents);
        newKeyDetail = semitones != 0 ? "Recorded in " + noteName (keyRoot) + mode
                     : std::abs (cents) >= 5 ? "Tuned " + juce::String (std::abs (cents)) + (cents > 0 ? " cents sharp" : " cents flat")
                                             : "Same notes as " + noteName (keyRoot + (isMinor ? 3 : 9)) + (isMinor ? " major" : " minor");
    }
    else if (loaded)
        newKeyDetail = "No clear key";

    const double speed = plugin.getSpeed();
    if (loaded)
        newTempoDetail = snapshot.sourceBpm > 0.0 ? "Plays at " + juce::String (snapshot.sourceBpm * speed, 1) + " BPM"
                                                  : juce::String ("No steady tempo. Click to type one");

    if (newKey != keyText || newKeyDetail != keyDetail || newTempoDetail != tempoDetail)
    {
        keyText = newKey;  keyDetail = newKeyDetail;  tempoDetail = newTempoDetail;
        repaint();
    }

    // The menu lists target keys in the sample's own mode, and shows where it sits now.
    const int menuState = keyRoot < 0 ? 0 : isMinor ? 2 : 1;
    if ((int) keyBox.getProperties().getWithDefault ("menuState", -1) != menuState)
    {
        keyBox.getProperties().set ("menuState", menuState);
        keyBox.clear (juce::dontSendNotification);
        for (int i = 0; menuState > 0 && i < 12; ++i)
            keyBox.addItem (noteName (i) + mode, i + 1);
    }
    keyBox.setEnabled (keyRoot >= 0);
    if (! keyBox.isPopupActive())
        keyBox.setSelectedId (keyRoot >= 0 && semitones != 0 ? (keyRoot + semitones + 12) % 12 + 1 : 0, juce::dontSendNotification);

    if (! bpm.isBeingEdited())
        bpm.setText (snapshot.sourceBpm > 0.0 ? juce::String (snapshot.sourceBpm, 1) : "--", juce::dontSendNotification);
    bpm.setEnabled (loaded);
    for (auto* b : { &halve, &twice }) b->setEnabled (loaded && snapshot.sourceBpm > 0.0);
    for (auto* b : { &byHits, &evenly }) b->setEnabled (loaded);
    sync.setEnabled (true);
    knobs[2]->slider.setEnabled (! (sync.getToggleState() && snapshot.sourceBpm > 0.0 && plugin.getHostBpm() > 0.0));
    repaint (readoutArea);
}

void ChopLabEditor::paint (juce::Graphics& g)
{
    g.fillAll (theme::body);

    g.setColour (theme::ink);
    g.setFont (font (22.0f, true));
    g.drawText ("ChopLab", 20, 14, 110, 28, juce::Justification::centredLeft);

    g.setFont (font (14.0f));
    g.setColour (theme::quiet);
    const auto status = snapshot.source == nullptr ? juce::String()
                      : snapshot.message.isNotEmpty() ? snapshot.message
                      : snapshot.source->file.getFileName();
    g.drawText (status, readoutArea, juce::Justification::centredLeft);

    auto drawReadout = [&g] (juce::Rectangle<int> area, const juce::String& title, const juce::String& detail)
    {
        g.setColour (theme::panel);
        g.fillRoundedRectangle (area.toFloat(), 4.0f);
        area = area.reduced (14, 8);
        g.setColour (theme::quiet);
        g.setFont (font (13.0f));
        g.drawText (title, area.removeFromTop (16), juce::Justification::centredLeft);
        g.drawText (detail, area.removeFromBottom (16), juce::Justification::centredLeft);
    };
    drawReadout (keyArea, "Key", keyDetail);
    drawReadout (tempoArea, "Sample tempo", tempoDetail);
    g.setColour (theme::ink);
    g.setFont (font (26.0f, true));
    g.drawText (keyText, keyArea.reduced (14, 24), juce::Justification::centredLeft);
}

void ChopLabEditor::resized()
{
    auto area = getLocalBounds().reduced (20, 14);

    auto header = area.removeFromTop (28);
    load.setBounds (header.removeFromRight (120));
    header.removeFromRight (8);
    evenly.setBounds (header.removeFromRight (110));
    header.removeFromRight (8);
    byHits.setBounds (header.removeFromRight (110));
    header.removeFromLeft (110);
    header.removeFromRight (12);
    readoutArea = header;

    area.removeFromTop (12);
    wave.setBounds (area.removeFromTop (180));
    area.removeFromTop (12);

    auto readouts = area.removeFromTop (84);
    keyArea = readouts.removeFromLeft (readouts.getWidth() / 2 - 6);
    readouts.removeFromLeft (12);
    tempoArea = readouts;
    keyBox.setBounds (keyArea.withTrimmedLeft (keyArea.getWidth() - 144).withTrimmedRight (14).withSizeKeepingCentre (130, 28));
    {
        auto t = tempoArea.reduced (14, 24);
        bpm.setBounds (t.removeFromLeft (100).expanded (0, 2));
        auto right = tempoArea.reduced (14, 0).withTrimmedLeft (110);
        right = right.withSizeKeepingCentre (right.getWidth(), 28);
        sync.setBounds (right.removeFromRight (186));
        halve.setBounds (right.removeFromLeft (36));
        right.removeFromLeft (6);
        twice.setBounds (right.removeFromLeft (36));
    }

    area.removeFromTop (12);
    auto bottom = area.removeFromBottom (108);
    area.removeFromBottom (12);

    constexpr int gap = 8;
    const int padWidth = (area.getWidth() - gap * 7) / 8, padHeight = (area.getHeight() - gap) / 2;
    for (int i = 0; i < numPads; ++i)
        pads[(size_t) i]->setBounds (area.getX() + (i % 8) * (padWidth + gap), area.getY() + (i / 8) * (padHeight + gap), padWidth, padHeight);

    auto switches = bottom.removeFromRight (160);
    bottom.removeFromRight (16);
    gate.setBounds (switches.removeFromTop (30));
    mono.setBounds (switches.removeFromTop (30));
    switches.removeFromTop (8);
    baseBox.setBounds (switches.removeFromTop (28));

    const int knobWidth = bottom.getWidth() / (int) knobs.size();
    for (auto& knob : knobs)
    {
        auto k = bottom.removeFromLeft (knobWidth);
        knob->label.setBounds (k.removeFromTop (20));
        knob->slider.setBounds (k);
    }
}
