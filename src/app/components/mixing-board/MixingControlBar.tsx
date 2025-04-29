// src/components/mixing-board/MixingControlBar.tsx
'use client';

import React, { useCallback } from 'react';
// MasterWaveformDisplay is used here
import { MasterWaveformDisplay } from './MasterWaveformDisplay';

// Import necessary types
// Assuming these types are defined in your types file
import { Song, Album, Band } from '@/types';
// TrackAudioData is now needed as a prop here again for the MasterWaveformDisplay
import { TrackAudioData } from '../../app/bands/[bandId]/albums/[albumId]/songs/[songId]/mix/page';


// Define the props for the MixingControlBar component
interface MixingControlBarProps {
    songName: string;
    albumName: string;
    bandName: string;

    // Playback state and controls
    isPlaying: boolean;
    currentTime: number;
    duration: number;
    masterVolume: number; // Assuming master volume is controlled here
    isAudioLoading: boolean; // Add loading state to disable controls

    // Handlers for playback and master volume
    onPlayPause: () => void;
    onSeek: (timeInSeconds: number) => void; // onSeek is crucial for the master waveform click
    onMasterVolumeChange: (volume: number) => void;

    // trackAudioData is needed here for the MasterWaveformDisplay
    trackAudioData: TrackAudioData[];

    // --- Add props for Save Mix functionality ---
    onSaveMix: () => void;
    isSavingMix: boolean;
    // --- End Add props ---

    // --- Add props for Download Mix functionality ---
    onDownloadMix: () => void; // Handler for the download button click
    isDownloadingMix: boolean; // State to indicate if download is in progress
    // --- End Add props ---

    // --- Add props for Reset Mix functionality ---
    onResetMix: () => void; // Handler for the reset button click
    isResettingMix: boolean; // State to indicate if reset is in progress
    // --- End Add props ---
}

export const MixingControlBar: React.FC<MixingControlBarProps> = ({
    songName,
    albumName,
    bandName,
    isPlaying,
    currentTime,
    duration,
    masterVolume,
    isAudioLoading, // Receive loading state
    onPlayPause,
    onSeek, // Keep onSeek prop for potential future master timeline
    onMasterVolumeChange,
    trackAudioData, // Receive trackAudioData
    onSaveMix, // Receive save mix handler
    isSavingMix, // Receive saving state
    onDownloadMix, // Receive download mix handler
    isDownloadingMix, // Receive downloading state
    onResetMix, // Receive reset mix handler
    isResettingMix, // Receive resetting state
}) => {

    // Format time for display (MM:SS)
    const formatTime = (timeInSeconds: number): string => {
        const minutes = Math.floor(timeInSeconds / 60);
        const seconds = Math.floor(timeInSeconds % 60);
        const formattedSeconds = seconds < 10 ? `0${seconds}` : `${seconds}`;
        return `${minutes}:${formattedSeconds}`;
    };

    const handleMasterVolumeSliderChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const volume = parseFloat(event.target.value);
        onMasterVolumeChange(volume);
    }, [onMasterVolumeChange]);

    // Check if there are tracks loaded to disable controls
    const hasTracks = trackAudioData.length > 0;


    return (
        // Fixed position at the bottom
        <div className="fixed bottom-0 left-0 right-0 bg-gray-900 p-4 shadow-lg border-t border-gray-700 z-50">
            <div className="container mx-auto flex flex-col md:flex-row items-center justify-between space-y-4 md:space-y-0 md:space-x-8">

                {/* Left Section: Playback Controls and Time */}
                <div className="flex-grow w-full md:w-auto flex flex-col items-center space-y-4">

                    {/* Master Waveform Display */}
                    {/* Only render if there are tracks loaded */}
                    {hasTracks && (
                         <MasterWaveformDisplay
                             trackAudioData={trackAudioData} // Pass the combined track data
                             currentTime={currentTime}       // Pass current time
                             duration={duration}             // Pass total duration
                             onSeek={onSeek}                 // Pass seek handler for clicking
                         />
                    )}


                    {/* Playback Buttons and Time */}
                    <div className="flex items-center space-x-6">
                        {/* Play/Pause Button */}
                        <button
                            onClick={onPlayPause}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-full text-sm shadow-lg transition duration-200 ease-in-out transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={!hasTracks || isAudioLoading || isDownloadingMix || isResettingMix} // Disable if no tracks, audio is loading, downloading, or resetting
                        >
                            {isPlaying ? 'Pause' : 'Play'}
                        </button>

                        {/* Current Time / Duration Display */}
                        <div className="text-sm text-gray-300 font-mono">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </div>

                        {/* Seek Slider (Optional - can be integrated with waveform click) */}
                        {/* If using waveform click for seek, this slider might be redundant or used for fine-tuning */}
                        {/* <div className="flex-grow">
                            <input
                                type="range"
                                min="0"
                                max={duration}
                                step="0.1"
                                value={currentTime}
                                onChange={(e) => onSeek(parseFloat(e.target.value))}
                                className="w-full h-2 bg-gray-500 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                disabled={duration === 0}
                            />
                        </div> */}
                    </div>
                </div>

                {/* Right Section: Master Volume Control and Action Buttons */}
                <div className="flex items-center space-x-4"> {/* Increased space */}
                     {/* Master Volume Control */}
                     <div className="flex items-center space-x-2">
                          <label htmlFor="master-volume" className="text-sm text-gray-400">Master Vol</label>
                          <input
                              id="master-volume"
                              type="range"
                              min="0"
                              max="1"
                              step="0.01"
                              value={masterVolume} // Controlled component
                              onChange={handleMasterVolumeSliderChange}
                              className="w-24 h-2 bg-gray-500 rounded-lg appearance-none cursor-pointer accent-blue-500"
                              disabled={isAudioLoading || isDownloadingMix || isResettingMix} // Disable while audio is loading, downloading, or resetting
                          />
                          {/* Optional: Display master volume value */}
                          {/* <span className="text-sm text-gray-400">{masterVolume.toFixed(2)}</span> */}
                     </div>

                     {/* Save Mix Button */}
                     <button
                         onClick={onSaveMix}
                         className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-md text-sm shadow-lg transition duration-200 ease-in-out transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                         disabled={!hasTracks || isAudioLoading || isSavingMix || isDownloadingMix || isResettingMix} // Disable if no tracks, loading, saving, downloading, or resetting
                     >
                         {isSavingMix ? 'Saving Mix...' : 'Save Mix'}
                     </button>

                     {/* Download Mix Button */}
                     <button
                         onClick={onDownloadMix} // Connect to the handler
                         className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded-md text-sm shadow-lg transition duration-200 ease-in-out transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                         disabled={!hasTracks || isAudioLoading || isDownloadingMix || isPlaying || isResettingMix} // Disable if no tracks, loading, downloading, playing, or resetting
                     >
                         {isDownloadingMix ? 'Preparing Download...' : 'Download Mix'}
                     </button>

                     {/* Reset Mix Button */}
                      <button
                          onClick={onResetMix} // Connect to the handler
                          className="bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded-md text-sm shadow-lg transition duration-200 ease-in-out transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!hasTracks || isAudioLoading || isResettingMix || isPlaying || isSavingMix || isDownloadingMix} // Disable if no tracks, loading, resetting, playing, saving, or downloading
                      >
                          {isResettingMix ? 'Resetting...' : 'Reset Mix'}
                      </button>
                </div>

            </div>
        </div>
    );
};
