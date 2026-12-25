#include "PluginProcessor.h"
#include "PluginEditor.h"

static juce::AudioProcessorValueTreeState::ParameterLayout createParameters()
{
    using namespace juce;

    const auto withUnit = [] (const char* unit, int decimals)
    {
        return AudioParameterFloatAttributes()
            .withLabel (unit)
            .withStringFromValueFunction ([decimals] (float v, int) { return String (v, decimals); });
    };

    return {
        std::make_unique<AudioParameterChoice> (ParameterID { "speed", 1 }, "Speed",
                                                StringArray { "1/2", "1/4", "1/8" }, 0),
        std::make_unique<AudioParameterChoice> (ParameterID { "cycle", 1 }, "Cycle",
                                                StringArray { "1/8", "1/4", "1/2", "1 bar", "2 bars", "4 bars" }, 3),
        std::make_unique<AudioParameterFloat> (ParameterID { "fade", 1 }, "Fade",
                                               NormalisableRange<float> (1.0f, 100.0f, 0.1f, 0.4f), 5.0f,
                                               withUnit ("ms", 1)),
        std::make_unique<AudioParameterFloat> (ParameterID { "mix", 1 }, "Mix",
                                               NormalisableRange<float> (0.0f, 100.0f, 0.1f), 100.0f,
                                               withUnit ("%", 0))
    };
}

HalfspeedProcessor::HalfspeedProcessor()
    : AudioProcessor (BusesProperties()
                          .withInput ("Input", juce::AudioChannelSet::stereo())
                          .withOutput ("Output", juce::AudioChannelSet::stereo())),
      parameters (*this, nullptr, "Halfspeed", createParameters()),
      speed (parameters.getRawParameterValue ("speed")),
      cycle (parameters.getRawParameterValue ("cycle")),
      fade (parameters.getRawParameterValue ("fade")),
      mix (parameters.getRawParameterValue ("mix"))
{
}

void HalfspeedProcessor::prepareToPlay (double sampleRate, int)
{
    engine.prepare (sampleRate, getTotalNumOutputChannels());
}

bool HalfspeedProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    return out == layouts.getMainInputChannelSet()
        && (out == juce::AudioChannelSet::mono() || out == juce::AudioChannelSet::stereo());
}

void HalfspeedProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)
{
    juce::ScopedNoDenormals noDenormals;
    HalfspeedEngine::Transport transport;

    if (auto* host = getPlayHead())
    {
        if (const auto position = host->getPosition())
        {
            if (const auto bpm = position->getBpm(); bpm && *bpm > 0.0)
                lastBpm = *bpm;

            if (const auto signature = position->getTimeSignature();
                signature && signature->numerator > 0 && signature->denominator > 0)
                beatsPerBar = signature->numerator * 4.0 / signature->denominator;

            if (const auto ppq = position->getPpqPosition())
            {
                transport.playing = position->getIsPlaying();
                transport.beat = *ppq;
            }
        }
    }

    transport.bpm = lastBpm;

    const double cycles[] = { 0.5, 1.0, 2.0, beatsPerBar, beatsPerBar * 2.0, beatsPerBar * 4.0 };

    HalfspeedEngine::Settings settings;
    settings.stepEighths = 4 >> juce::jlimit (0, 2, juce::roundToInt (speed->load()));
    settings.cycleBeats = cycles[juce::jlimit (0, 5, juce::roundToInt (cycle->load()))];
    settings.fadeMs = fade->load();
    settings.mix = mix->load() / 100.0f;

    engine.process (buffer.getArrayOfWritePointers(), buffer.getNumChannels(), buffer.getNumSamples(),
                    settings, transport);

    cycleProgress = (float) engine.cycleProgress();
}

juce::AudioProcessorEditor* HalfspeedProcessor::createEditor()
{
    return new HalfspeedEditor (*this);
}

void HalfspeedProcessor::getStateInformation (juce::MemoryBlock& data)
{
    if (const auto xml = parameters.copyState().createXml())
        copyXmlToBinary (*xml, data);
}

void HalfspeedProcessor::setStateInformation (const void* data, int size)
{
    if (const auto xml = getXmlFromBinary (data, size); xml != nullptr && xml->hasTagName (parameters.state.getType()))
        parameters.replaceState (juce::ValueTree::fromXml (*xml));
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new HalfspeedProcessor();
}
