cmake_minimum_required(VERSION 3.24)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
    set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)
endif()
set(CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "Oldest macOS to support")

project(ChopLab VERSION 0.1.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(juce
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 9.0.7
    GIT_SHALLOW ON)
FetchContent_Declare(signalsmith-stretch
    GIT_REPOSITORY https://github.com/Signalsmith-Audio/signalsmith-stretch.git
    GIT_TAG 1.4.0
    GIT_SHALLOW ON)
FetchContent_MakeAvailable(juce signalsmith-stretch)

if(APPLE)
    set(CHOPLAB_FORMATS AU Standalone)
else()
    set(CHOPLAB_FORMATS VST3 Standalone)
endif()

# PLUGIN_MANUFACTURER_CODE and PLUGIN_CODE identify the plugin to Logic.
# Changing either one makes Logic treat it as a different plugin.
juce_add_plugin(ChopLab
    PRODUCT_NAME "ChopLab"
    COMPANY_NAME "Radical Graphics"
    BUNDLE_ID graphics.radical.choplab
    PLUGIN_MANUFACTURER_CODE Rdcl
    PLUGIN_CODE Chop
    FORMATS ${CHOPLAB_FORMATS}
    IS_SYNTH TRUE
    NEEDS_MIDI_INPUT TRUE
    AU_MAIN_TYPE kAudioUnitType_MusicDevice
    COPY_PLUGIN_AFTER_BUILD ${APPLE})

set(CHOPLAB_SOURCES
    src/Analysis.cpp
    src/Kit.cpp
    src/PluginProcessor.cpp
    src/PluginEditor.cpp)
set(CHOPLAB_LIBS
    juce::juce_audio_utils
    juce::juce_dsp
    signalsmith-stretch)
set(CHOPLAB_DEFS
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0)

target_sources(ChopLab PRIVATE ${CHOPLAB_SOURCES})
target_compile_definitions(ChopLab PUBLIC ${CHOPLAB_DEFS})
target_link_libraries(ChopLab
    PRIVATE ${CHOPLAB_LIBS}
    PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)

option(CHOPLAB_TESTS "Build the command-line tests" OFF)
if(CHOPLAB_TESTS)
    juce_add_console_app(ChopLabTests PRODUCT_NAME "ChopLabTests")
    target_sources(ChopLabTests PRIVATE test/Tests.cpp ${CHOPLAB_SOURCES})
    target_include_directories(ChopLabTests PRIVATE src)
    target_compile_definitions(ChopLabTests PRIVATE ${CHOPLAB_DEFS} JucePlugin_Name="ChopLab")
    target_link_libraries(ChopLabTests PRIVATE ${CHOPLAB_LIBS} juce::juce_recommended_config_flags)
endif()
