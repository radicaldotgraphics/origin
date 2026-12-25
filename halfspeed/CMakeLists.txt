cmake_minimum_required(VERSION 3.22)
project(Halfspeed VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "Oldest macOS to support")

if(APPLE)
    enable_language(OBJC OBJCXX)
endif()

# Point -DJUCE_PATH at a local copy to skip the download.
set(JUCE_PATH "" CACHE PATH "Local JUCE checkout")
if(JUCE_PATH)
    add_subdirectory(${JUCE_PATH} JUCE)
else()
    include(FetchContent)
    FetchContent_Declare(JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG 9.0.7
        GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(JUCE)
endif()

# Hosts identify the plugin by these codes. Changing them breaks saved projects.
juce_add_plugin(Halfspeed
    COMPANY_NAME "Radical"
    BUNDLE_ID graphics.radical.halfspeed
    PLUGIN_MANUFACTURER_CODE Rdcl
    PLUGIN_CODE Hspd
    FORMATS AU VST3 Standalone
    PRODUCT_NAME "Halfspeed"
    AU_MAIN_TYPE kAudioUnitType_Effect
    VST3_CATEGORIES Fx Modulation
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "Halfspeed slows down whatever comes in on your audio input."
    COPY_PLUGIN_AFTER_BUILD ${APPLE})

target_sources(Halfspeed PRIVATE
    source/PluginProcessor.cpp
    source/PluginEditor.cpp)

juce_add_binary_data(HalfspeedAssets SOURCES assets/Orbitron-Bold.ttf)

target_compile_definitions(Halfspeed PUBLIC
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0)

target_link_libraries(Halfspeed
    PRIVATE HalfspeedAssets
            juce::juce_audio_utils
    PUBLIC juce::juce_recommended_config_flags
           juce::juce_recommended_lto_flags
           juce::juce_recommended_warning_flags)

enable_testing()
add_executable(engine_tests tests/engine_tests.cpp)
add_test(NAME engine_tests COMMAND engine_tests)
