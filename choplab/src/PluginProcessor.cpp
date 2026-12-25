#include "PluginProcessor.h"
#include "PluginEditor.h"

// To add a control: add it here, read it with param ("yourId"), and give it a knob in PluginEditor.cpp.
static juce::AudioProcessorValueTreeState::ParameterLayout makeParameters()
{
    using namespace juce;
    auto id = [] (const char* name) { return ParameterID { name, 1 }; };
    auto skewed = [] (float low, float high, float centre)
    {
        NormalisableRange<float> range (low, high);
        range.setSkewForCentre (centre);
        return range;
    };
    auto unit = [] (const char* text, int decimals)
    {
        return AudioParameterFloatAttributes().withLabel (text)
            .withStringFromValueFunction ([=] (float v, int) { return String (v, decimals); });
    };

    AudioProcessorValueTreeState::ParameterLayout layout;
    layout.add (std::make_unique<AudioParameterInt>   (id ("pitch"),   "Pitch", -12, 12, 0));
    layout.add (std::make_unique<AudioParameterFloat> (id ("fine"),    "Fine", NormalisableRange<float> (-100.0f, 100.0f, 1.0f), 0.0f, unit ("ct", 0)));
    layout.add (std::make_unique<AudioParameterFloat> (id ("speed"),   "Speed", skewed (50.0f, 200.0f, 100.0f), 100.0f, unit ("%", 0)));
    layout.add (std::make_unique<AudioParameterBool>  (id ("sync"),    "Sync to Host", false));
    layout.add (std::make_unique<AudioParameterFloat> (id ("attack"),  "Attack", skewed (0.0f, 500.0f, 60.0f), 0.0f, unit ("ms", 0)));
    layout.add (std::make_unique<AudioParameterFloat> (id ("release"), "Release", skewed (2.0f, 2000.0f, 200.0f), 30.0f, unit ("ms", 0)));
    layout.add (std::make_unique<AudioParameterFloat> (id ("cutoff"),  "Filter", skewed (60.0f, 20000.0f, 1500.0f), 20000.0f, unit ("Hz", 0)));
    layout.add (std::make_unique<AudioParameterFloat> (id ("gain"),    "Volume", NormalisableRange<float> (-36.0f, 12.0f), 0.0f, unit ("dB", 1)));
    layout.add (std::make_unique<AudioParameterBool>  (id ("gate"),    "Hold to Play", false));
    layout.add (std::make_unique<AudioParameterBool>  (id ("mono"),    "One at a Time", true));
    layout.add (std::make_unique<AudioParameterChoice> (id ("base"),   "First Pad Note", StringArray { "C3 (keyboard)", "C1 (drum pads)" }, 0));
    return layout;
}

ChopLabProcessor::ChopLabProcessor()
    : AudioProcessor (BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
      Thread ("ChopLab worker"),
      parameters (*this, nullptr, "ChopLab", makeParameters())
{
    formats.registerBasicFormats();
    for (auto& p : progress) p = -1.0f;
    uiMidi.reset (44100.0);
    startThread();
}

ChopLabProcessor::~ChopLabProcessor()
{
    stopThread (10000);
}

bool ChopLabProcessor::isBusesLayoutSupported (const BusesLayout& layout) const
{
    return layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
}

//==============================================================================
// State shared with the editor

void ChopLabProcessor::loadFile (const juce::File& file)
{
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        pendingLoad = std::make_unique<LoadRequest> (LoadRequest { file, {}, -1.0 });
    }
    notify();
}

ChopLabProcessor::Snapshot ChopLabProcessor::getSnapshot() const
{
    const std::lock_guard<std::mutex> lock (stateLock);
    return state;
}

void ChopLabProcessor::setStarts (std::vector<int> starts)
{
    std::sort (starts.begin(), starts.end());
    starts.erase (std::unique (starts.begin(), starts.end()), starts.end());
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        state.starts = std::move (starts);
        ++state.revision;
    }
    updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
}

void ChopLabProcessor::setSourceBpm (double bpm)
{
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        state.sourceBpm = bpm > 0.0 ? juce::jlimit (20.0, 400.0, bpm) : 0.0;
    }
    updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
}

void ChopLabProcessor::setMessage (const juce::String& text, bool isBusy)
{
    const std::lock_guard<std::mutex> lock (stateLock);
    state.message = text;
    state.busy = isBusy;
}

double ChopLabProcessor::getSemitones() const   { return param ("pitch") + param ("fine") / 100.0; }
int ChopLabProcessor::getFirstNote() const      { return param ("base") < 0.5f ? 60 : 36; }

double ChopLabProcessor::getSpeed() const
{
    double sourceBpm;
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        sourceBpm = state.sourceBpm;
    }
    if (param ("sync") > 0.5f && sourceBpm > 0.0 && hostBpm > 0.0)
        return juce::jlimit (0.25, 4.0, hostBpm / sourceBpm);
    return param ("speed") / 100.0;
}

//==============================================================================
// Worker thread

RenderSpec ChopLabProcessor::currentSpec() const
{
    RenderSpec spec;
    spec.semitones = getSemitones();
    spec.speed = getSpeed();
    spec.outputSampleRate = outputSampleRate;
    const std::lock_guard<std::mutex> lock (stateLock);
    spec.starts = state.starts;
    return spec;
}

void ChopLabProcessor::run()
{
    std::shared_ptr<const Source> renderedSource;
    RenderSpec rendered, previous;

    while (! threadShouldExit())
    {
        std::unique_ptr<LoadRequest> load;
        std::shared_ptr<const Source> source;
        {
            const std::lock_guard<std::mutex> lock (stateLock);
            load = std::move (pendingLoad);
        }
        if (load != nullptr)
            performLoad (*load);
        {
            const std::lock_guard<std::mutex> lock (stateLock);
            source = state.source;
        }

        const auto spec = currentSpec();
        // While a knob is still moving, wait for it to settle before rendering.
        const bool settled = spec == previous;
        previous = spec;

        if (source != nullptr && settled && (source != renderedSource || spec != rendered))
        {
            setMessage ("Rendering", true);
            auto kit = renderKit (source->audio, source->sampleRate, spec, [this, &spec]
            {
                if (threadShouldExit() || currentSpec() != spec)
                    return true;
                const std::lock_guard<std::mutex> lock (stateLock);
                return pendingLoad != nullptr;
            });
            if (kit != nullptr)
            {
                publish (std::move (kit));
                rendered = spec;
                renderedSource = source;
            }
            setMessage ({}, false);
        }

        // Free kits that no voice is playing any more.
        kitsInUse.erase (std::remove_if (kitsInUse.begin(), kitsInUse.end(),
                                         [] (auto& k) { return k.use_count() == 1; }), kitsInUse.end());
        wait (40);
    }
}

void ChopLabProcessor::publish (std::shared_ptr<const Kit> kit)
{
    kitsInUse.push_back (kit);
    const juce::SpinLock::ScopedLockType lock (kitLock);
    latestKit.swap (kit);
}

void ChopLabProcessor::performLoad (const LoadRequest& request)
{
    setMessage ("Listening for key, tempo and chops", true);

    std::unique_ptr<juce::AudioFormatReader> reader (formats.createReaderFor (request.file));
    if (reader == nullptr || reader->lengthInSamples < 1 || reader->sampleRate <= 0.0)
    {
        const bool missing = ! request.file.existsAsFile();
        setMessage (missing ? "Can't find " + request.file.getFileName() + ". Drop it here to relink."
                            : "Can't read " + request.file.getFileName() + ". Try a WAV, AIFF or MP3.", false);
        const std::lock_guard<std::mutex> lock (stateLock);
        if (missing && state.source == nullptr)
        {
            missingFile = request.file;
            state.starts = request.starts;
            state.sourceBpm = juce::jmax (0.0, request.bpm);
        }
        return;
    }

    constexpr double maxSeconds = 600.0;
    auto source = std::make_shared<Source>();
    source->file = request.file;
    source->sampleRate = reader->sampleRate;
    const int length = (int) juce::jmin ((double) reader->lengthInSamples, maxSeconds * reader->sampleRate);
    source->audio.setSize ((int) juce::jlimit (1u, 2u, reader->numChannels), length);
    reader->read (&source->audio, 0, length, 0, true, true);
    source->analysis = analyse (source->audio, source->sampleRate);

    auto starts = request.starts;
    starts.erase (std::remove_if (starts.begin(), starts.end(), [length] (int s) { return s < 0 || s >= length; }), starts.end());
    if ((int) starts.size() > numPads)
        starts.resize (numPads);
    if (starts.empty())
        starts = chopsFromOnsets (source->analysis, length, numPads);

    const std::lock_guard<std::mutex> lock (stateLock);
    missingFile = juce::File();
    state.sourceBpm = request.bpm >= 0.0 ? request.bpm : source->analysis.bpm;
    state.starts = std::move (starts);
    state.source = std::move (source);
    state.message.clear();
    state.busy = false;
    ++state.revision;
}

//==============================================================================
// Audio thread

void ChopLabProcessor::prepareToPlay (double sampleRate, int blockSize)
{
    outputSampleRate = sampleRate;
    uiMidi.reset (sampleRate);
    for (auto& v : voices) { v.stop(); v.envelope.setSampleRate (sampleRate); }
    filter.prepare ({ sampleRate, (juce::uint32) juce::jmax (1, blockSize), 2 });
    filter.setType (juce::dsp::StateVariableTPTFilterType::lowpass);
    gain.reset (sampleRate, 0.02);
    gain.setCurrentAndTargetValue (juce::Decibels::decibelsToGain (param ("gain")));
}

void ChopLabProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    const juce::ScopedNoDenormals noDenormals;
    buffer.clear();

    if (auto* playHead = getPlayHead())
        if (auto position = playHead->getPosition())
            if (auto bpm = position->getBpm())
                hostBpm = *bpm;

    {
        // If the worker is mid-swap, carry on with the old kit and pick the new one up next block.
        const juce::SpinLock::ScopedTryLockType lock (kitLock);
        if (lock.isLocked() && latestKit != audioKit)
            audioKit = latestKit;
    }

    uiMidi.removeNextBlockOfMessages (midi, buffer.getNumSamples());

    int done = 0;
    for (const auto event : midi)
    {
        const int at = juce::jlimit (done, buffer.getNumSamples(), event.samplePosition);
        renderVoices (buffer, done, at - done);
        done = at;
        handleMidi (event.getMessage());
    }
    renderVoices (buffer, done, buffer.getNumSamples() - done);
    midi.clear();

    const float cutoff = param ("cutoff");
    filter.setCutoffFrequency (juce::jmin (cutoff, (float) (outputSampleRate * 0.45)));
    juce::dsp::AudioBlock<float> block (buffer);
    juce::dsp::ProcessContextReplacing<float> context (block);
    context.isBypassed = cutoff > 19500.0f;
    filter.process (context);

    gain.setTargetValue (juce::Decibels::decibelsToGain (param ("gain")));
    gain.applyGain (buffer, buffer.getNumSamples());

    std::array<float, numPads> now;
    now.fill (-1.0f);
    for (auto& v : voices)
        if (v.active() && v.chokeStep == 0.0f)
            now[(size_t) v.pad] = (float) v.position / (float) v.kit->pads[(size_t) v.pad].getNumSamples();
    for (size_t i = 0; i < now.size(); ++i)
        progress[i] = now[i];
}

void ChopLabProcessor::handleMidi (const juce::MidiMessage& message)
{
    if (message.isAllNotesOff() || message.isAllSoundOff())
    {
        for (auto& v : voices) if (v.active()) v.envelope.noteOff();
        return;
    }

    const int pad = message.getNoteNumber() - getFirstNote();
    if (! message.isNoteOnOrOff() || pad < 0 || pad >= numPads)
        return;

    if (message.isNoteOff())
    {
        if (param ("gate") > 0.5f)
            for (auto& v : voices) if (v.active() && v.pad == pad) v.envelope.noteOff();
        return;
    }

    if (audioKit == nullptr || pad >= (int) audioKit->pads.size())
        return;

    // Retriggering a pad always cuts itself off; "One at a Time" cuts everything else off too.
    const float chokeStep = (float) (1.0 / (0.004 * outputSampleRate));
    for (auto& v : voices)
        if (v.active() && (v.pad == pad || param ("mono") > 0.5f))
            v.chokeStep = chokeStep;

    Voice* voice = &voices[0];
    for (auto& v : voices)
    {
        if (! v.active()) { voice = &v; break; }
        if (v.age < voice->age) voice = &v;
    }

    voice->kit = audioKit;
    voice->pad = pad;
    voice->position = 0;
    voice->age = ++voiceCounter;
    voice->velocity = message.getFloatVelocity();
    voice->choke = 1.0f;
    voice->chokeStep = 0.0f;
    voice->envelope.reset();
    voice->envelope.setParameters ({ param ("attack") / 1000.0f, 0.0f, 1.0f, param ("release") / 1000.0f });
    voice->envelope.noteOn();
}

void ChopLabProcessor::renderVoices (juce::AudioBuffer<float>& buffer, int start, int count)
{
    if (count <= 0)
        return;

    auto* left = buffer.getWritePointer (0, start);
    auto* right = buffer.getWritePointer (1, start);

    for (auto& v : voices)
    {
        if (! v.active())
            continue;

        const auto& audio = v.kit->pads[(size_t) v.pad];
        const auto* inLeft = audio.getReadPointer (0);
        const auto* inRight = audio.getReadPointer (audio.getNumChannels() - 1);

        for (int i = 0; i < count; ++i)
        {
            if (v.position >= audio.getNumSamples() || v.choke <= 0.0f || ! v.envelope.isActive())
            {
                v.stop();
                break;
            }
            const float level = v.envelope.getNextSample() * v.velocity * v.choke;
            v.choke -= v.chokeStep;
            left[i] += inLeft[v.position] * level;
            right[i] += inRight[v.position] * level;
            ++v.position;
        }
    }

    // Let go of kits nobody is playing. The worker holds its own reference, so nothing is freed here.
    for (auto& v : voices)
        if (! v.active() && v.kit != nullptr)
            v.kit.reset();
}

void ChopLabProcessor::padDown (int pad)
{
    auto m = juce::MidiMessage::noteOn (1, getFirstNote() + pad, 1.0f);
    m.setTimeStamp (juce::Time::getMillisecondCounterHiRes() * 0.001);
    uiMidi.addMessageToQueue (m);
}

void ChopLabProcessor::padUp (int pad)
{
    auto m = juce::MidiMessage::noteOff (1, getFirstNote() + pad);
    m.setTimeStamp (juce::Time::getMillisecondCounterHiRes() * 0.001);
    uiMidi.addMessageToQueue (m);
}

//==============================================================================
// Saving with the Logic project

void ChopLabProcessor::getStateInformation (juce::MemoryBlock& destination)
{
    auto tree = parameters.copyState();
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        const auto file = pendingLoad != nullptr ? pendingLoad->file
                        : state.source != nullptr ? state.source->file : missingFile;
        const auto& starts = pendingLoad != nullptr ? pendingLoad->starts : state.starts;
        juce::StringArray list;
        for (int s : starts) list.add (juce::String (s));
        tree.setProperty ("file", file.getFullPathName(), nullptr);
        tree.setProperty ("starts", list.joinIntoString (" "), nullptr);
        tree.setProperty ("bpm", pendingLoad != nullptr ? pendingLoad->bpm : state.sourceBpm, nullptr);
    }
    if (auto xml = tree.createXml())
        copyXmlToBinary (*xml, destination);
}

void ChopLabProcessor::setStateInformation (const void* data, int size)
{
    auto xml = getXmlFromBinary (data, size);
    if (xml == nullptr)
        return;

    auto tree = juce::ValueTree::fromXml (*xml);
    if (! tree.hasType (parameters.state.getType()))
        return;

    parameters.replaceState (tree);
    const auto path = tree.getProperty ("file").toString();
    if (path.isEmpty())
        return;

    LoadRequest request { juce::File (path), {}, (double) tree.getProperty ("bpm", -1.0) };
    for (auto& s : juce::StringArray::fromTokens (tree.getProperty ("starts").toString(), false))
        request.starts.push_back (s.getIntValue());
    {
        const std::lock_guard<std::mutex> lock (stateLock);
        pendingLoad = std::make_unique<LoadRequest> (std::move (request));
    }
    notify();
}

juce::AudioProcessorEditor* ChopLabProcessor::createEditor() { return new ChopLabEditor (*this); }
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()     { return new ChopLabProcessor(); }
