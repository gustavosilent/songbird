// src/components/mixing-board/TracklistWrapper.tsx
'use client';

import React, { useCallback, useEffect } from 'react';
import { TrackControl } from './TrackControl'; // Import the TrackControl component

// Import necessary types
import { Track } from '@/types'; // Original track data type
// Import the TrackAudioData interface defined in MixingBoardPage
import { TrackAudioData } from '../../../app/bands/[bandId]/albums/[albumId]/songs/[songId]/mix/page'; // Adjust path if necessary


// Define the props for the TracklistWrapper component
interface TracklistWrapperProps {
    // Array of track data including audio nodes and mixing state (state prop)
    trackAudioData: TrackAudioData[];
    // State setter for trackAudioData (passed down from parent)
    setTrackAudioData: React.Dispatch<React.SetStateAction<TrackAudioData[]>>;

    // Global solo state (state prop)
    soloedTrackIds: Set<string>;
    // State setter for soloedTrackIds (passed down from parent)
    setSoloedTrackIds: React.Dispatch<React.SetStateAction<Set<string>>>;

    // Playback state and handlers (passed down to TrackControl)
    currentTime: number;
    duration: number;
    onSeek: (timeInSeconds: number) => void; // Pass seek handler down

    // Handlers passed down from the parent (only delete remains here)
    // onDeleteTrack: (trackId: string) => void; // Removed delete handler
}

export const TracklistWrapper: React.FC<TracklistWrapperProps> = ({
    trackAudioData,
    setTrackAudioData, // Receive the setter
    soloedTrackIds,
    setSoloedTrackIds, // Receive the setter
    currentTime, // Receive playback state
    duration,
    onSeek,
    // onDeleteTrack, // Removed delete handler
}) => {

    // --- Helper function to calculate and apply effective gain (MOVED HERE) ---
    const applyEffectiveGainToTracks = useCallback((tracks: TrackAudioData[], currentSoloedTrackIds: Set<string>) => {
        const isAnyTrackSoloed = currentSoloedTrackIds.size > 0;

        tracks.forEach(track => {
            const isThisTrackSoloed = currentSoloedTrackIds.has(track.trackId);

            // Calculate effective gain based on solo and mute state
            let effectiveGain = track.currentVolume; // Start with the desired volume

            if (isAnyTrackSoloed && !isThisTrackSoloed) {
                effectiveGain = 0; // Mute if any track is soloed and this one isn't
            } else if (track.isMuted) {
                effectiveGain = 0; // Mute if this track is explicitly muted (and not muted by solo)
            }

            // Apply the calculated effective gain to the gain node
            track.gainNode.gain.value = effectiveGain;
        });

         // Note: We don't call setTrackAudioData here anymore because the state update
         // that triggers the gain calculation happens in the individual handlers below
         // before calling this function. This function's purpose is just to apply the gain
         // to the audio nodes based on the *current* state passed to it.

    }, []); // Dependencies: No external dependencies needed for the logic itself


        // --- Effect to apply gain when track data or solo state changes ---
        useEffect(() => {
            console.log("[TracklistWrapper] Applying effective gain due to state/prop change.");
            applyEffectiveGainToTracks(trackAudioData, soloedTrackIds);
        }, [trackAudioData, soloedTrackIds, applyEffectiveGainToTracks]); // Dependencies: trackAudioData, soloedTrackIds, applyEffectiveGainToTracks
        // --- End Effect ---

    // --- Mixing Control Handlers (MOVED HERE) ---

    const handleTrackVolumeChange = useCallback((trackId: string, volume: number) => {
        setTrackAudioData(prevData => {
            const updatedTracks = prevData.map(track => {
                if (track.trackId === trackId) {
                    // Ensure volume is within the valid range [0, 1]
                    const newVolume = Math.max(0, Math.min(1, volume));
                    // Update the currentVolume state for this track
                    return { ...track, currentVolume: newVolume };
                }
                return track;
            });
             // Recalculate and apply effective gain for ALL tracks based on the updated state
            applyEffectiveGainToTracks(updatedTracks, soloedTrackIds);
            return updatedTracks; // Return the updated state
        });
    }, [setTrackAudioData, applyEffectiveGainToTracks, soloedTrackIds]); // Dependencies: setters, helper, soloed state


    const handleTrackPanChange = useCallback((trackId: string, pan: number) => {
        setTrackAudioData(prevData =>
            prevData.map(track => {
                if (track.trackId === trackId) {
                    // Ensure pan is within the valid range [-1, 1]
                    const newPan = Math.max(-1, Math.min(1, pan));
                    // Update the currentPan state for this track and apply to node
                    if ('pan' in track.panNode) { // StereoPannerNode
                         track.panNode.pan.value = newPan;
                    } else { // PannerNode
                         track.panNode.positionX.value = newPan;
                    }
                    return { ...track, currentPan: newPan }; // Store the new pan value
                }
                return track;
            })
        );
         // Note: Pan changes don't affect other tracks' gains, no need to call applyEffectiveGainToTracks here
    }, [setTrackAudioData]); // Dependency: setter


    const handleTrackMuteToggle = useCallback((trackId: string, isMuted: boolean) => {
        setTrackAudioData(prevData => {
            const updatedTracks = prevData.map(track => {
                if (track.trackId === trackId) {
                    // Update the isMuted state for this track
                    return { ...track, isMuted: isMuted };
                }
                return track;
            });
            // Recalculate and apply effective gain for ALL tracks based on the updated state
            applyEffectiveGainToTracks(updatedTracks, soloedTrackIds);
            return updatedTracks; // Return the updated state
        });
    }, [setTrackAudioData, applyEffectiveGainToTracks, soloedTrackIds]); // Dependencies: setters, helper, soloed state


    const handleTrackSoloToggle = useCallback((trackId: string, isSoloed: boolean) => {
        // Update the soloed state within the trackAudioData first
        setTrackAudioData(prevData => {
            const updatedTracks = prevData.map(track => {
                if (track.trackId === trackId) {
                    // Update the isSoloed state for this track
                    return { ...track, isSoloed: isSoloed };
                }
                return track;
            });

             // --- Update the global soloedTrackIds set based on the new track states ---
             const newSoloedSet = new Set<string>();
             updatedTracks.forEach(track => {
                 if (track.isSoloed) {
                     newSoloedSet.add(track.trackId);
                 }
             });
             setSoloedTrackIds(newSoloedSet); // Update the global soloed state (in parent)

             // --- Recalculate and apply effective gain for ALL tracks based on the NEW soloed state ---
             applyEffectiveGainToTracks(updatedTracks, newSoloedSet);
             // --- End Recalculate ---

            return updatedTracks; // Return the updated state
        });
         // Note: setSoloedTrackIds is called inside the setTrackAudioData callback
    }, [setTrackAudioData, setSoloedTrackIds, applyEffectiveGainToTracks]); // Dependencies: setters, helper


    // --- End Mixing Control Handlers ---


    return (
        <div className="space-y-2"> {/* Reduced space between tracks */}
            {/* Map over trackAudioData to render TrackControl for each loaded track */}
            {trackAudioData.map(trackData => {

                return (
                    <TrackControl
                        key={trackData.trackId} // Use trackId as key
                        // Pass the original track details from trackData
                        track={trackData.originalTrack}
                        // Pass the individual track's audio buffer
                        audioBuffer={trackData.buffer}
                        gainNode={trackData.gainNode}
                        panNode={trackData.panNode}

                        // Pass current mixing state
                        currentVolume={trackData.currentVolume}
                        currentPan={trackData.currentPan}
                        isMuted={trackData.isMuted}
                        isSoloed={trackData.isSoloed}
                        // Pass global solo state down
                        isAnyTrackSoloed={soloedTrackIds.size > 0} // Use the soloedTrackIds state directly

                        // Pass global playback state and handlers
                        currentTime={currentTime}
                        duration={duration}
                        onSeek={onSeek}

                        // Pass handlers (now defined in TracklistWrapper)
                        onVolumeChange={handleTrackVolumeChange}
                        onPanChange={handleTrackPanChange}
                        onMuteToggle={handleTrackMuteToggle}
                        onSoloToggle={handleTrackSoloToggle}
                        // onDeleteTrack={onDeleteTrack} // Removed delete handler prop

                        isDeleting={trackData.isDeleting} // Keep if parent might still pass it
                    />
                );
            })}
        </div>
    );
};
