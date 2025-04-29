'use client';

import React, { useState, useEffect } from 'react';
import { Track } from '@/types';

interface TrackStripProps {
  track: Track;
  onVolumeChange: (trackId: string, volume: number) => void;
  onPanChange: (trackId: string, pan: number) => void;
  onMuteToggle: (trackId: string, isMuted: boolean) => void;
  onSoloToggle: (trackId: string, isSoloed: boolean) => void;

  initialVolume?: number;
  initialPan?: number;
  initialMuted?: boolean;
  initialSoloed?: boolean;

  disabled?: boolean; // Added disabled prop
}

export const TrackStrip: React.FC<TrackStripProps> = ({
  track,
  onVolumeChange,
  onPanChange,
  onMuteToggle,
  onSoloToggle,
  initialVolume = 1,
  initialPan = 0,
  initialMuted = false,
  initialSoloed = false,
  disabled = false, // Default value for disabled prop
}) => {
  const [volume, setVolume] = useState(initialVolume);
  const [pan, setPan] = useState(initialPan);
  const [isMuted, setIsMuted] = useState(initialMuted);
  const [isSoloed, setIsSoloed] = useState(initialSoloed);

  useEffect(() => {
    setVolume(initialVolume);
    setPan(initialPan);
    setIsMuted(initialMuted);
    setIsSoloed(initialSoloed);
  }, [initialVolume, initialPan, initialMuted, initialSoloed]);

  const handleVolumeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    onVolumeChange(track.id, newVolume);
  };

  const handlePanInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPan = parseFloat(e.target.value);
    setPan(newPan);
    onPanChange(track.id, newPan);
  };

  const handleMuteButtonClick = () => {
    const newMutedState = !isMuted;
    setIsMuted(newMutedState);
    onMuteToggle(track.id, newMutedState);
  };

  const handleSoloButtonClick = () => {
    const newSoloedState = !isSoloed;
    setIsSoloed(newSoloedState);
    onSoloToggle(track.id, newSoloedState);
  };

  return (
    <div
      className={`bg-gray-700 p-3 rounded w-40 flex-shrink-0 flex flex-col ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <h3 className="text-md font-semibold mb-2 text-white truncate">
        {track.icon} {track.name}
      </h3>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-300">Vol ({volume.toFixed(2)})</label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={handleVolumeInputChange}
          disabled={disabled} // Disable input
          className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-50"
        />
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-300">Pan ({pan.toFixed(2)})</label>
        <input
          type="range"
          min="-1"
          max="1"
          step="0.01"
          value={pan}
          onChange={handlePanInputChange}
          disabled={disabled} // Disable input
          className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-50"
        />
      </div>

      <div className="flex space-x-2 mt-auto">
        <button
          className={`px-3 py-1 text-xs font-bold rounded ${isMuted ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-600 hover:bg-gray-500'} text-white disabled:opacity-50 disabled:cursor-not-allowed`}
          onClick={handleMuteButtonClick}
          aria-pressed={isMuted}
          disabled={disabled} // Disable button
        >
          M
        </button>
        <button
          className={`px-3 py-1 text-xs font-bold rounded ${isSoloed ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-gray-600 hover:bg-gray-500'} text-white disabled:opacity-50 disabled:cursor-not-allowed`}
          onClick={handleSoloButtonClick}
          aria-pressed={isSoloed}
          disabled={disabled} // Disable button
        >
          S
        </button>
      </div>
    </div>
  );
};
