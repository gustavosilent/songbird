// src/components/mixing-board/MasterWaveformDisplay.tsx
'use client';

import React, { useRef, useEffect, useCallback } from 'react';

// Import the TrackAudioData interface from the main mixing page
import { TrackAudioData } from '@/app/bands/[bandId]/albums/[albumId]/songs/[songId]/mix/page'; // Adjust path if necessary

interface MasterWaveformDisplayProps {
  trackAudioData: TrackAudioData[]; // Array of track data including audio buffers
  currentTime: number; // Current playback time in seconds
  duration: number; // Total duration in seconds
  // Add a handler for seeking if you want the waveform to be clickable
  onSeek?: (timeInSeconds: number) => void;
}

export const MasterWaveformDisplay: React.FC<MasterWaveformDisplayProps> = ({
  trackAudioData,
  currentTime,
  duration,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Use a ref to store the static combined gray waveform image data
  const staticCombinedWaveformImageRef = useRef<ImageData | null>(null);

  // Function to draw the combined waveform bars onto a context
  // Based on the bar drawing logic from waveform.md
  const drawCombinedWaveformBars = useCallback(
    (context: CanvasRenderingContext2D, tracks: TrackAudioData[]) => {
      const canvas = context.canvas;
      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      // Clear the context before drawing
      context.clearRect(0, 0, width, height);

      // Set waveform styles (gray for the master waveform)
      context.fillStyle = '#6b7280'; // Gray color for the waveform bars

      // Aggregate audio data from all tracks
      const combinedData: Float32Array[] = [];
      let maxSamples = 0;

      tracks.forEach((track) => {
        if (track.buffer && track.buffer.numberOfChannels > 0) {
          // Get data from the first channel
          const channelData = track.buffer.getChannelData(0);
          combinedData.push(channelData);
          if (channelData.length > maxSamples) {
            maxSamples = channelData.length;
          }
        }
      });

      if (combinedData.length === 0 || maxSamples === 0) {
        // No audio data to draw, draw a placeholder background
        context.fillStyle = '#4b5563'; // Darker gray for background if no waveform
        context.fillRect(0, 0, width, height);
        context.font = '12px Arial';
        context.fillStyle = '#9ca3af';
        context.textAlign = 'center';
        context.fillText('No waveform data', width / 2, height / 2);
        // Store null for static image if no data
        staticCombinedWaveformImageRef.current = null;
        return;
      }

      // --- Combined Waveform Drawing with Bars (from waveform.md logic) ---
      // Draw vertical bars representing the peak amplitude in segments
      const samplesPerPixel = maxSamples / width; // Calculate samples per pixel based on canvas width

      for (let i = 0; i < width; i++) {
        const sampleStart = Math.floor(i * samplesPerPixel);
        const sampleEnd = Math.min(maxSamples, Math.floor((i + 1) * samplesPerPixel)); // Process one pixel width of samples

        let maxAmplitude = 0;
        // Find max amplitude across all combined tracks for this pixel segment
        for (let j = sampleStart; j < sampleEnd; j++) {
          let combinedAmplitude = 0;
          combinedData.forEach((channelData) => {
            if (j < channelData.length) {
              combinedAmplitude += channelData[j]; // Simple sum of amplitudes
            }
          });
          maxAmplitude = Math.max(maxAmplitude, Math.abs(combinedAmplitude)); // Use absolute value for height
        }

        // Scale amplitude to fit canvas height
        const barHeight = maxAmplitude * (height / 2); // Scale by half height

        // Draw a filled rectangle (bar) for the waveform segment
        // Draw from centerY - barHeight up to centerY + barHeight
        context.fillRect(i, centerY - barHeight, 1, barHeight * 2); // Draw a 1-pixel wide bar
      }

      // Store the drawn static combined waveform as an ImageData object
      staticCombinedWaveformImageRef.current = context.getImageData(0, 0, width, height);
    },
    [trackAudioData]
  ); // Regenerate static image if trackAudioData changes

  // Function to render the waveform using the static image and draw the playback indicator
  const renderWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear the canvas for the new frame
    context.clearRect(0, 0, width, height);

    // Draw the static combined gray waveform image
    if (staticCombinedWaveformImageRef.current) {
      context.putImageData(staticCombinedWaveformImageRef.current, 0, 0);
    } else {
      // If no static image (e.g., no audio data), draw the placeholder background
      context.fillStyle = '#4b5563';
      context.fillRect(0, 0, width, height);
      context.font = '12px Arial';
      context.fillStyle = '#9ca3af';
      context.textAlign = 'center';
      context.fillText('No waveform data', width / 2, height / 2);
    }

    // --- Draw Playback Indicator ---
    if (duration > 0) {
      const playbackPositionX = (currentTime / duration) * width;
      context.strokeStyle = '#ec4899'; // Red color for playback indicator
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(playbackPositionX, 0);
      context.lineTo(playbackPositionX, height);
      context.stroke();
    }
  }, [currentTime, duration]); // Re-render when currentTime or duration changes

  // Effect to handle canvas resizing and trigger image regeneration and redraw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      // Get the actual display size
      const displayWidth = canvas.offsetWidth;
      const displayHeight = canvas.offsetHeight;

      // Check if the canvas drawing buffer size needs to be updated
      if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
        // Set canvas internal drawing buffer size to match display size
        canvas.width = displayWidth;
        canvas.height = displayHeight;
        // --- BUG FIX: Get context here ---
        const context = canvas.getContext('2d');
        if (context) {
          // Regenerate static image and redraw after resizing
          drawCombinedWaveformBars(context, trackAudioData); // Regenerate static image
          // Use a timeout to ensure the browser has a chance to paint after resize
          setTimeout(() => renderWaveform(), 0);
        } else {
          console.error('[MasterWaveformDisplay] Could not get canvas context during resize.');
        }
        // --- End BUG FIX ---
      } else {
        // If size hasn't changed, just trigger a render (might be needed on initial load)
        renderWaveform();
      }
    };

    // Initial resize and draw
    resizeCanvas();

    // Add event listener for window resize
    window.addEventListener('resize', resizeCanvas);

    // Clean up event listener on component unmount
    return () => {
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [trackAudioData, drawCombinedWaveformBars, renderWaveform]); // Re-run effect if trackData, drawing, or render functions change

  // Effect to render the waveform when currentTime changes (for playback indicator)
  useEffect(() => {
    // Only render if the canvas is ready and we have duration
    if (canvasRef.current && duration > 0) {
      renderWaveform();
    }
  }, [currentTime, duration, renderWaveform]); // Re-render when currentTime or duration updates

  // Handle click on waveform for seeking
  const handleCanvasClick = useCallback(
    (event: React.MouseEvent<HTMLCanvasElement>) => {
      if (!canvasRef.current || !onSeek || duration === 0) return;

      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const clickX = event.clientX - rect.left; // X position relative to the canvas

      // Calculate the time based on the click position
      const clickedTime = (clickX / canvas.width) * duration;

      // Call the parent's onSeek handler
      onSeek(clickedTime);
    },
    [onSeek, duration]
  ); // Dependencies: onSeek handler, duration

  return (
    <div className="w-full h-16 bg-gray-800 rounded-md overflow-hidden relative cursor-pointer">
      {' '}
      {/* Container for waveform */}
      <canvas
        ref={canvasRef}
        className="w-full h-full" // Tailwind classes for display size
        onClick={handleCanvasClick}
        // No cursor style change needed as the container handles it
      ></canvas>
      {/* Optional: Add time markers or other overlays here */}
    </div>
  );
};
