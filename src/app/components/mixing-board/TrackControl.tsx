// src/components/mixing-board/TrackControl.tsx
'use client';

import React, { useCallback } from 'react';
import { WaveformDisplay } from './WaveformDisplay'; // Import the WaveformDisplay component

// Assuming these types are defined in your types file
import { Track } from '@/types';

// Define the props for the TrackControl component
interface TrackControlProps {
  // Original track data (for display)
  track: Track; // Expecting the full Track object

  // Audio buffer for this specific track (for waveform display)
  audioBuffer: AudioBuffer | null;

  // Audio nodes (passed down to manipulate audio properties)
  gainNode: GainNode;
  panNode: PannerNode | StereoPannerNode; // Use union type

  // Current state of mixing controls for this track (managed by parent)
  currentVolume: number; // 0.0 to 1.0
  currentPan: number; // -1.0 to 1.0
  isMuted: boolean;
  isSoloed: boolean;
  isAnyTrackSoloed: boolean; // Global state from parent

  // Playback state and handlers (passed down for waveform and potential future controls)
  currentTime: number;
  duration: number;
  onSeek: (timeInSeconds: number) => void; // Pass seek handler down

  // Handlers to communicate changes back to the parent
  onVolumeChange: (trackId: string, volume: number) => void;
  onPanChange: (trackId: string, pan: number) => void;
  onMuteToggle: (trackId: string, isMuted: boolean) => void;
  onSoloToggle: (trackId: string, isSoloed: boolean) => void;
  onDeleteTrack: (trackId: string) => void; // Handler for deleting the track

  // Optional state for UI feedback (e.g., during deletion)
  isDeleting?: boolean;
}

export const TrackControl: React.FC<TrackControlProps> = ({
  track,
  audioBuffer, // Receive the audio buffer
  currentVolume,
  currentPan,
  isMuted,
  isSoloed,
  isAnyTrackSoloed,
  currentTime, // Receive playback state
  duration,
  onSeek,
  onVolumeChange,
  onPanChange,
  onMuteToggle,
  onSoloToggle,
  onDeleteTrack,
  isDeleting = false,
}) => {
  // Handlers that call the parent handlers with the trackId
  const handleVolumeSliderChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const volume = parseFloat(event.target.value);
      onVolumeChange(track.id, volume);
    },
    [track.id, onVolumeChange]
  );

  const handlePanSliderChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const pan = parseFloat(event.target.value);
      onPanChange(track.id, pan);
    },
    [track.id, onPanChange]
  );

  const handleMuteButtonClick = useCallback(() => {
    // Toggle mute state
    onMuteToggle(track.id, !isMuted);
  }, [track.id, isMuted, onMuteToggle]);

  const handleSoloButtonClick = useCallback(() => {
    // Toggle solo state
    onSoloToggle(track.id, !isSoloed);
  }, [track.id, isSoloed, onSoloToggle]);

  const handleDeleteButtonClick = useCallback(() => {
    onDeleteTrack(track.id);
  }, [track.id, onDeleteTrack]);

  // Determine if the mute button should be disabled
  // Mute is disabled if ANY track is soloed AND this track is NOT soloed
  const isMuteDisabled = isAnyTrackSoloed && !isSoloed;

  // Determine if the solo button should be disabled (e.g., if only one track exists)
  // This check needs to be done in the parent (TracklistWrapper or MixingBoardPage)
  // and passed down if needed, as TrackControl doesn't know about its siblings count.
  // For now, let's assume the parent handles disabling the Solo button if it's the only track.
  // We can add a prop like `canSolo: boolean` if needed.

  return (
    // Adjusted height and layout for the track control strip
    <div
      className={`bg-gray-700 p-3 rounded-md shadow-sm flex items-stretch space-x-4 h-32 ${isDeleting ? 'opacity-50' : ''}`}
    >
      {' '}
      {/* Increased height */}
      {/* Left Section: Buttons and Track Name */}
      <div className="flex flex-col justify-between items-center w-20">
        {' '}
        {/* Fixed width for controls */}
        {/* Track Name */}
        <span className="text-xs font-medium text-gray-200 truncate w-full text-center mb-1 whitespace-normal">
          {track.name}
        </span>
        {/* Mute/Solo Buttons */}
        <div className="flex space-x-1 mb-1">
          {/* Mute Button */}
          <button
            onClick={handleMuteButtonClick}
            className={`w-8 h-8 rounded flex items-center justify-center text-xs font-bold
                                    ${isMuted ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-600 hover:bg-gray-500'}
                                    text-white disabled:opacity-50 disabled:cursor-not-allowed`}
            disabled={isMuteDisabled || isDeleting} // Disable if muted by solo or deleting
          >
            M
          </button>

          {/* Solo Button */}
          <button
            onClick={handleSoloButtonClick}
            className={`w-8 h-8 rounded flex items-center justify-center text-xs font-bold
                                    ${isSoloed ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-gray-600 hover:bg-gray-500'}
                                    text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed`}
            // Disable solo button if deleting. Add logic here or in parent to disable if only 1 track.
            disabled={isDeleting}
          >
            S
          </button>
        </div>
        {/* Delete Button */}
        {/* <button
          onClick={handleDeleteButtonClick}
          className="bg-red-600 hover:bg-red-700 text-white font-bold py-1 px-2 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed w-full"
          disabled={isDeleting}
        >
          {isDeleting ? 'Del...' : 'Delete'}
        </button> */}
      </div>
      {/* Middle Section: Waveform Display */}
      <div className="flex-grow h-full">
        {' '}
        {/* Waveform takes available space */}
        <WaveformDisplay
          audioBuffer={audioBuffer} // Pass the individual track's audio buffer
          currentTime={currentTime}
          duration={duration}
          onSeek={onSeek} // Pass seek handler down
        />
      </div>
      {/* Right Section: Volume and Pan Sliders */}
      <div className="flex flex-col justify-center items-center space-y-4 w-16 px-20">
        {' '}
        {/* Fixed width for sliders */}
        {/* Volume Slider */}
        <div className="flex flex-col items-center w-full">
          <label htmlFor={`volume-${track.id}`} className="text-xs text-gray-400 mb-1">
            Vol {(currentVolume*100).toFixed(0)}%
          </label>
          <input
            id={`volume-${track.id}`}
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={currentVolume} // Controlled component
            onChange={handleVolumeSliderChange}
            // Rotate slider vertically - requires custom CSS or Tailwind utility if available
            // For now, keep horizontal or add a transform style
            className="w-full h-2 bg-gray-500 rounded-lg appearance-none cursor-pointer accent-blue-500 transform origin-center"
            style={{ width: '80px' }} // Adjust width after rotation if needed
            // Disable slider if track is effectively muted by solo or explicitly muted
            disabled={(isAnyTrackSoloed && !isSoloed) || isMuted || isDeleting}
          />
          {/* Optional: Display volume value */}
        </div>
        {/* Pan Slider */}
        <div className="flex flex-col items-center w-full">
          <label htmlFor={`pan-${track.id}`} className="text-xs text-gray-400 mb-1">
            Pan {(currentPan*100).toFixed(0)}
          </label>
          <input
            id={`pan-${track.id}`}
            type="range"
            min="-1"
            max="1"
            step="0.01"
            value={currentPan} // Controlled component
            onChange={handlePanSliderChange}
            // Rotate slider vertically
            className="w-full h-2 bg-gray-500 rounded-lg appearance-none cursor-pointer accent-blue-500 transform origin-center"
            style={{ width: '80px' }} // Adjust width after rotation if needed
            // Disable pan slider if track is effectively muted by solo or explicitly muted
            disabled={(isAnyTrackSoloed && !isSoloed) || isMuted || isDeleting}
          />
          {/* Optional: Display pan value */}
        </div>
      </div>
    </div>
  );
};
