// This file will contain helper functions for the Web Audio API

export const createAudioContext = () => {
  // Ensure consistent AudioContext across browsers
  const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContext) {
    console.error('Web Audio API is not supported in this browser.');
    return null;
  }
  // Create AudioContext, handling potential need for user interaction to start
  const audioContext = new AudioContext();
  console.log('AudioContext created.');
  // Return the context, but it might be in 'suspended' state initially
  return audioContext;
};

/**
 * Loads an audio file from a URL and decodes it into an AudioBuffer.
 * @param audioContext The active AudioContext.
 * @param url The URL of the audio file.
 * @returns A Promise that resolves with the AudioBuffer.
 */
export const loadAudioFile = async (
  audioContext: AudioContext,
  url: string
): Promise<AudioBuffer> => {
  console.log(`Loading audio file: ${url}`);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    console.log(`Audio file loaded and decoded: ${url}`);
    return audioBuffer;
  } catch (error) {
    console.error(`Error loading or decoding audio file: ${url}`, error);
    throw error; // Re-throw to be caught by the caller
  }
};

// TODO: Add functions for connecting nodes, controlling parameters, etc.
