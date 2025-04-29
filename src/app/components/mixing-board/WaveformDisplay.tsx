// src/components/mixing-board/WaveformDisplay.tsx
'use client';

import React, { useRef, useEffect, useCallback } from 'react';

// Import the TrackAudioData interface from the main mixing page (still needed for type reference if helpful)
// import { TrackAudioData } from '../../app/bands/[bandId]/albums/[albumId]/songs/[songId]/mix/page'; // Adjust path if necessary

interface WaveformDisplayProps {
  // Now accepts a single AudioBuffer for the track
  audioBuffer: AudioBuffer | null;
  currentTime: number; // Current playback time in seconds
  duration: number; // Total duration in seconds (still needed for scaling/clipping)
  // Add a handler for seeking if you want the waveform to be clickable
  onSeek?: (timeInSeconds: number) => void;
}

export const WaveformDisplay: React.FC<WaveformDisplayProps> = ({
  audioBuffer, // Receive a single audio buffer
  currentTime,
  duration,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Use refs to store pre-rendered waveform images for performance
  const staticGrayWaveformImageRef = useRef<ImageData | null>(null);
  const staticPinkWaveformImageRef = useRef<ImageData | null>(null);

  // Function to draw the waveform bars onto a context with a specific color
  // Now works with a single audioBuffer
  // This is based on the drawStaticWaveform from waveform.md, adapted to take a buffer and color
  const drawWaveformBars = useCallback(
    (context: CanvasRenderingContext2D, buffer: AudioBuffer, fillStyle: string) => {
      const canvas = context.canvas; // Use context.canvas to get the canvas element
      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      // Clear the context before drawing the bars (important for generating static images)
      context.clearRect(0, 0, width, height);

      // Set waveform styles
      context.fillStyle = fillStyle; // Use the passed fill style
      // No stroke or lineWidth needed for filled bars

      // Get data from the first channel (assuming mono or stereo)
      const channelData = buffer.getChannelData(0);
      const numSamples = channelData.length;

      if (numSamples === 0) {
        // No audio data to draw
        return;
      }

      // --- Waveform Drawing with Bars (from waveform.md) ---
      // Draw vertical bars representing the peak amplitude in segments
      const samplesPerPixel = numSamples / width; // Calculate samples per pixel based on canvas width

      // context.beginPath(); // Not needed for drawing filled rectangles

      for (let i = 0; i < width; i++) {
        const sampleStart = Math.floor(i * samplesPerPixel);
        const sampleEnd = Math.min(numSamples, Math.floor((i + 1) * samplesPerPixel)); // Process one pixel width of samples

        let maxAmplitude = 0;
        // Find max amplitude in this segment
        for (let j = sampleStart; j < sampleEnd; j++) {
          maxAmplitude = Math.max(maxAmplitude, Math.abs(channelData[j])); // Use absolute value for height
        }

        // Scale amplitude to fit canvas height
        const barHeight = maxAmplitude * (height / 2); // Scale by half height

        // Draw a filled rectangle (bar) for the waveform segment
        // Draw from centerY - barHeight up to centerY + barHeight
        context.fillRect(i, centerY - barHeight, 1, barHeight * 2); // Draw a 1-pixel wide bar
      }

      // context.stroke(); // Not needed for drawing filled rectangles
    },
    []
  ); // Dependencies: No external dependencies needed for the drawing logic itself

  // Function to generate and store the static waveform images (gray and pink bars)
  // Now works with a single audioBuffer
  const generateStaticWaveformImages = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !audioBuffer) {
      // Check for audioBuffer availability
      staticGrayWaveformImageRef.current = null;
      staticPinkWaveformImageRef.current = null;
      return;
    }

    const context = canvas.getContext('2d');
    if (!context) {
      staticGrayWaveformImageRef.current = null;
      staticPinkWaveformImageRef.current = null;
      return;
    }

    const width = canvas.width;
    const height = canvas.height;

    // --- Generate Gray Waveform Image ---
    // Create a temporary canvas to draw the gray waveform
    const tempCanvasGray = document.createElement('canvas');
    tempCanvasGray.width = width;
    tempCanvasGray.height = height;
    const tempContextGray = tempCanvasGray.getContext('2d');

    if (tempContextGray) {
      drawWaveformBars(tempContextGray, audioBuffer, '#6b7280'); // Pass audioBuffer and color
      staticGrayWaveformImageRef.current = tempContextGray.getImageData(0, 0, width, height); // Store as ImageData
    } else {
      staticGrayWaveformImageRef.current = null;
    }

    // --- Generate Pink Waveform Image ---
    // Create a temporary canvas to draw the pink waveform
    const tempCanvasPink = document.createElement('canvas');
    tempCanvasPink.width = width;
    tempCanvasPink.height = height;
    const tempContextPink = tempCanvasPink.getContext('2d');

    if (tempContextPink) {
      drawWaveformBars(tempContextPink, audioBuffer, '#ec4899'); // Draw in pink
      staticPinkWaveformImageRef.current = tempContextPink.getImageData(0, 0, width, height); // Store as ImageData
    } else {
      staticPinkWaveformImageRef.current = null;
    }

    console.log('[WaveformDisplay] Generated static waveform images for a single track.');
  }, [audioBuffer, drawWaveformBars]); // Regenerate if audioBuffer or drawing logic changes

  // Function to render the waveform using static images and clipping
  const renderWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear the canvas for the new frame
    context.clearRect(0, 0, width, height);

    // Calculate the playback position in pixels
    const playbackPositionX = duration > 0 ? (currentTime / duration) * width : 0;

    // --- Draw the Unplayed Section (Gray) ---
    // Draw the full gray waveform image as the base
    if (staticGrayWaveformImageRef.current) {
      // Draw the full gray image as the base
      context.putImageData(staticGrayWaveformImageRef.current, 0, 0);
    } else {
      // If no static image (e.g., no audio data), draw the placeholder background
      context.fillStyle = '#4b5563';
      context.fillRect(0, 0, width, height);
      context.font = '12px Arial';
      context.fillStyle = '#9ca3af';
      context.textAlign = 'center';
      context.fillText('No waveform data', width / 2, height / 2);
    }

    // --- Draw the Played Section (Pink) using Clipping ---
    // Only draw the pink section if we have static images and a played portion
    if (duration > 0 && staticPinkWaveformImageRef.current) {
      // Ensure playbackPositionX is within canvas bounds
      const clipWidth = Math.max(0, Math.min(width, playbackPositionX));

      // Only draw the pink section if there's a played portion
      if (clipWidth > 0) {
        context.save(); // Save the current canvas state
        context.beginPath();
        // Define the clipping rectangle for the played section (from 0 to playbackPositionX)
        context.rect(0, 0, clipWidth, height);
        context.clip(); // Apply the clipping path

        // Draw the full static pink waveform image within the clipped area
        context.putImageData(staticPinkWaveformImageRef.current, 0, 0);

        context.restore(); // Restore the canvas state (remove the clipping path)
      }
    }

    // --- Draw Playback Indicator ---
    // The playback indicator is now handled by the parent (TrackControl or MixingControlBar)
    // as it's a global indicator, not per-track. Remove from here.
    /*
        if (duration > 0) {
            context.strokeStyle = '#ef4444'; // Red color for playback indicator
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(playbackPositionX, 0);
            context.lineTo(playbackPositionX, height);
            context.stroke();
        }
        */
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
        // Regenerate static images and redraw after resizing
        generateStaticWaveformImages();
        // Use a timeout to ensure the browser has a chance to paint after resize
        setTimeout(() => renderWaveform(), 0);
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
  }, [audioBuffer, generateStaticWaveformImages, renderWaveform]); // Re-run when audioBuffer, image generation, or render function changes

  // Effect to render the waveform when currentTime changes (for colored sections)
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
    <div className="w-full h-full bg-gray-900 rounded-md overflow-hidden relative">
      {' '}
      {/* Container for waveform */}
      <canvas
        ref={canvasRef}
        className="w-full h-full" // Tailwind classes for display size
        onClick={handleCanvasClick}
        style={{ cursor: onSeek ? 'pointer' : 'default' }} // Change cursor if seeking is enabled
      ></canvas>
      {/* Optional: Add time markers or other overlays here */}
    </div>
  );
};
