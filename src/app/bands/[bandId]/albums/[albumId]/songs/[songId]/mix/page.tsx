// src/app/bands/[bandId]/albums/[albumId]/songs/[songId]/mix/page.tsx
'use client'; // This will be a client component for interactive mixing

import { useState, useEffect, useCallback, useRef } from 'react'; // Import useRef
import { useParams, useRouter } from 'next/navigation'; // Import useRouter
import Link from 'next/link';
import { useSession } from 'next-auth/react'; // Import useSession to get the logged-in user ID

// Import the new TrackControl and MixingControlBar components
// Ensure these paths are correct relative to this file
// Assuming components are in src/components/mixing-board/
import { TrackControl } from '../../../../../../../components/mixing-board/TrackControl';
import { MixingControlBar } from '../../../../../../../components/mixing-board/MixingControlBar';
import { TracklistWrapper } from '../../../../../../../components/mixing-board/TracklistWrapper'; // Import TracklistWrapper


// Import necessary types (ensure they match the API response structure)
// Assuming these types are defined in your types file located at '@/types'
import { Song, Album, Band, SongVersion, Track } from '@/types';

// Define a type to hold the audio data and mixing state for each track
// This interface is defined here because it's specific to the state managed by MixingBoardPage
// Export this interface for use in TracklistWrapper
export interface TrackAudioData {
    trackId: string;
    originalTrack: Track; // Reference to the original Track object (for display info)
    buffer: AudioBuffer; // The decoded audio buffer
    sourceNode: AudioBufferSourceNode | null; // The source node for playback (can be null if not playing)
    gainNode: GainNode; // Gain node for volume control
    panNode: PannerNode | StereoPannerNode; // Panner node for pan control (use union type)
    // Add other nodes for effects (EQ, etc.) here later

    // --- Mixing State for this track (managed by MixingBoardPage state) ---
    currentVolume: number; // The volume set by the slider (0.0 to 1.0)
    currentPan: number;     // -1.0 to 1.0
    isMuted: boolean; // Mute state for this track
    isSoloed: boolean; // Solo state for this track
    // --- End Mixing State ---

    isDeleting?: boolean; // Optional flag for UI feedback during deletion
}

// Define type for SavedSettings fetched from API
interface SavedSettings {
    id: string;
    userId: string;
    songVersionId: string;
    masterVolume: number;
    trackSettings: Array<{
        id: string;
        savedSettingsId: string;
        trackId: string;
        volume: number;
        pan: number;
        isMuted: boolean;
        isSoloed: boolean;
    }>;
    createdAt: string;
    updatedAt: string;
}


// Define the expected parameters from the URL
interface MixingBoardPageParams {
    bandId: string; // Still get these from URL for context/navigation
    albumId: string; // Still get these from URL for context/navigation
    songId: string; // Still get these from URL for context/navigation
}

export default function MixingBoardPage() {
    const params = useParams<MixingBoardPageParams>();
    const router = useRouter(); // Initialize useRouter
    const { data: session } = useSession(); // Get the user session

    const bandId = params.bandId; // Get bandId from URL
    const albumId = params.albumId; // Get albumId from URL
    const songId = params.songId; // Get songId from URL


    // --- State for fetched song details ---
    // Ensure this type matches the API response structure for GET /api/songs/[songId]
    const [songDetails, setSongDetails] = useState<(Song & {
         versions: (SongVersion & { tracks: Track[] })[];
         album: Album & { band: Band };
    }) | null>(null);
    // --- End State for fetched song details ---


    // --- Audio State ---
    // Use useRef for AudioContext and master nodes as they are not part of React's render cycle
    const audioContextRef = useRef<AudioContext | null>(null);
    const masterGainNodeRef = useRef<GainNode | null>(null);
    // State to hold the audio data and nodes for each track, including mixing state
    const [trackAudioData, setTrackAudioData] = useState<TrackAudioData[]>([]);
    const [isAudioLoading, setIsAudioLoading] = useState(false); // Loading state for decoding audio
    const [audioError, setAudioError] = useState<string | null>(null); // Error state for audio loading/playback
    // --- End Audio State ---


    // --- Playback State ---
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0); // Current playback time in seconds
    const [duration, setDuration] = useState(0); // Total duration of the song (longest track)
    // useRef to keep track of the animation frame ID for updating currentTime
    const animationFrameIdRef = useRef<number | null>(null);
    // useRef to store the time when playback started or was last paused
    const startTimeRef = useRef<number>(0); // Time when playback started (AudioContext time)
    const pauseTimeRef = useRef<number>(0); // Time when playback was paused (AudioContext time)
    // --- End Playback State ---


    // --- Mixing State (Mute/Solo) ---
    // Use a Set for efficient checking of soloed tracks - this state is derived from trackAudioData.isSoloed
    // We can keep it for quick checks, but the source of truth for individual track solo state is within trackAudioData
    const [soloedTrackIds, setSoloedTrackIds] = useState<Set<string>>(new Set()); // Keep for efficiency
    // --- End Mixing State ---

    // --- Saved Settings State ---
    const [isSettingsLoading, setIsSettingsLoading] = useState(false);
    const [settingsError, setSettingsError] = useState<string | null>(null);
    const [isSavingSettings, setIsSavingSettings] = useState(false);
    const [saveSettingsError, setSaveSettingsError] = useState<string | null>(null);
    const [saveSettingsSuccess, setSaveSettingsSuccess] = useState<string | null>(null);
    // --- End Saved Settings State ---

    // --- Download Mix State ---
    const [isDownloadingMix, setIsDownloadingMix] = useState(false);
    const [downloadMixError, setDownloadMixError] = useState<string | null>(null);
    // --- End Download Mix State ---

    // --- Reset Mix State ---
    const [isResettingMix, setIsResettingMix] = useState(false);
    // No separate error state for reset, maybe use general audioError or a new one if needed
    // --- End Reset Mix State ---
    

    // --- General Loading and Error States ---
    const [isLoading, setIsLoading] = useState(true); // Overall loading for initial data fetch
    const [error, setError] = useState<string | null>(null); // Error state for initial data fetch
    // --- End General Loading and Error States ---


    // --- Initialize AudioContext and Master Nodes ---
    useEffect(() => {
        // Create AudioContext only once when the component mounts
        if (!audioContextRef.current) {
            try {
                // Use window.AudioContext for better browser compatibility
                const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
                audioContextRef.current = new AudioContextClass();
                console.log("[MixingBoard] AudioContext initialized.");

                // Create Master Gain Node
                masterGainNodeRef.current = audioContextRef.current.createGain();
                masterGainNodeRef.current.connect(audioContextRef.current.destination);
                console.log("[MixingBoard] Master Gain Node created and connected.");

            } catch (e: any) {
                console.error("[MixingBoard] Error initializing AudioContext:", e);
                setAudioError(`Failed to initialize audio: ${e.message || 'Browser does not support AudioContext.'}`);
            }
        }

        // Clean up AudioContext on component unmount
        return () => {
            console.log("[MixingBoard] Cleaning up AudioContext.");
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                audioContextRef.current.close().catch(e => console.error("Error closing AudioContext:", e));
                audioContextRef.current = null;
                masterGainNodeRef.current = null;
            }
            // Cancel animation frame if running
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
            }
        };
    }, []); // Empty dependency array ensures this runs only once on mount/unmount


    // --- Load Saved Settings Function ---
    // Added loadedTracks as a parameter to apply settings after tracks are ready
    // Define this function BEFORE loadAudioTracks
    const loadSavedSettings = useCallback(async (versionId: string, loadedTracks: TrackAudioData[]) => {
         if (!session?.user?.id || !versionId || loadedTracks.length === 0) {
              console.log("[MixingBoard] Skipping loading saved settings: Prerequisites not met.");
              // If prerequisites aren't met, ensure we still apply default/initial settings to the nodes
              // based on the loadedTracks data that was just set.
              // This might involve a separate function call or ensuring the initial state application
              // in loadAudioTracks is robust. For now, the logic in loadAudioTracks sets defaults.
              return;
         }

         setIsSettingsLoading(true);
         setSettingsError(null);
         console.log(`[MixingBoard] Attempting to load saved settings for version ${versionId} and user ${session.user.id}`);

         try {
             const response = await fetch(`/api/songs/${songId}/versions/${versionId}/settings`);
             const data = await response.json();

             if (!response.ok) {
                 console.error('[MixingBoard] API Error fetching settings:', data);
                 // Don't throw an error if settings are just not found (status 200 with settings: null)
                 if (response.status !== 200 || data.settings !== null) {
                     throw new Error(data.message || response.statusText || 'Failed to fetch saved settings');
                 }
             }

             if (data.settings) {
                 console.log("[MixingBoard] Loaded saved settings:", data.settings);
                 const savedSettings: SavedSettings = data.settings;

                 // --- Apply loaded settings to trackAudioData state and audio nodes ---
                 setTrackAudioData(prevData => {
                     const updatedTracks = prevData.map(trackData => {
                         const savedTrackSetting = savedSettings.trackSettings.find(ts => ts.trackId === trackData.trackId);

                         if (savedTrackSetting) {
                             // Apply saved settings to audio nodes
                             trackData.gainNode.gain.value = savedTrackSetting.volume;
                             if ('pan' in trackData.panNode) {
                                 trackData.panNode.pan.value = savedTrackSetting.pan;
                             } else {
                                 // Fallback for PannerNode if needed, though StereoPannerNode is preferred
                                 trackData.panNode.positionX.value = savedTrackSetting.pan;
                             }
                             // Mute/Solo state is handled by TracklistWrapper based on state

                             // Update the state for this track
                             return {
                                 ...trackData,
                                 currentVolume: savedTrackSetting.volume,
                                 currentPan: savedTrackSetting.pan,
                                 isMuted: savedTrackSetting.isMuted,
                                 isSoloed: savedTrackSetting.isSoloed,
                             };
                         }
                         // If no saved settings for this track, keep current/default state
                         return trackData;
                     });

                      // Update soloedTrackIds set based on loaded settings from updatedTracks
                      const newSoloedSet = new Set<string>();
                      updatedTracks.forEach(track => {
                           if (track.isSoloed) {
                                newSoloedSet.add(track.trackId);
                           }
                      });
                      setSoloedTrackIds(newSoloedSet); // Update the global soloed state

                     return updatedTracks; // Return the updated state
                 });


                 // Apply master volume setting
                 if (masterGainNodeRef.current) {
                      masterGainNodeRef.current.gain.value = savedSettings.masterVolume;
                      // If you had a state variable for master volume, update it here too
                      // setMasterVolume(savedSettings.masterVolume); // Consider adding this state
                 }


             } else {
                  console.log("[MixingBoard] API returned no saved settings.");
                  // If no settings found, keep default/initial state (already set in loadAudioTracks)
             }


         } catch (err: any) {
             console.error("[MixingBoard] Error loading saved settings:", err);
             setSettingsError(`Could not load saved settings: ${err.message || 'An unknown error occurred'}`);
         } finally {
             setIsSettingsLoading(false);
         }
    }, [session?.user?.id, songId, setTrackAudioData, masterGainNodeRef, setSoloedTrackIds]); // Dependencies: session user id, songId, state setters, ref


    // --- Load and Decode Audio Tracks ---
    // Modified to accept versionId and now calls loadSavedSettings AFTER decoding
    // Define this function AFTER loadSavedSettings
    const loadAudioTracks = useCallback(async (tracks: Track[], versionId: string) => {
        if (!audioContextRef.current) {
            setAudioError("AudioContext is not initialized.");
            return;
        }
        setIsAudioLoading(true); // Start audio loading state
        setAudioError(null); // Clear previous audio errors
        setTrackAudioData([]); // Clear previous track data

        const audioContext = audioContextRef.current;
        const masterGainNode = masterGainNodeRef.current;

        if (!masterGainNode) {
             setAudioError("Master Gain Node is not initialized.");
             setIsAudioLoading(false);
             return;
        }


        const trackPromises = tracks.map(async (track) => {
            if (!track.fileUrl) {
                console.warn(`[MixingBoard] Track ${track.id} has no fileUrl. Skipping.`);
                return null; // Skip tracks without a file URL
            }

            const fileUrl = track.fileUrl;
            console.log(`[MixingBoard] Loading audio for track ${track.id} from: ${fileUrl}`);

            try {
                // Fetch the audio file
                const response = await fetch(fileUrl);
                if (!response.ok) {
                    throw new Error(`Failed to fetch audio file: ${response.statusText}`);
                }
                // Get the audio data as an ArrayBuffer
                const arrayBuffer = await response.arrayBuffer();

                // Decode the audio data
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                console.log(`[MixingBoard] Successfully decoded audio for track ${track.id}. Duration: ${audioBuffer.duration}s`);

                // Create audio nodes for this track
                // Source node will be created when playback starts
                const gainNode = audioContext.createGain();
                // Use StereoPannerNode for modern browsers, fallback to PannerNode if needed
                const panNode = audioContext.createStereoPanner ? audioContext.createStereoPanner() : audioContext.createPanner();

                // Connect nodes: gain -> pan -> master gain
                gainNode.connect(panNode);
                panNode.connect(masterGainNode);

                // --- Initialize Mixing State for the track ---
                // Default initial values
                const initialVolume = 1.0;
                const initialPan = 0.0;
                const isMuted = false;
                const isSoloed = false;

                // Set initial values on the nodes
                gainNode.gain.value = initialVolume; // Start with initial volume applied
                if ('pan' in panNode) { // StereoPannerNode
                     panNode.pan.value = initialPan;
                } else { // PannerNode (less common for simple stereo pan)
                     panNode.positionX.value = initialPan;
                }
                 // --- End Initialize Mixing State ---


                // Return the track data and its audio nodes, including mixing state
                return {
                    trackId: track.id,
                    originalTrack: track, // --- ADDED: Store the original track object ---
                    buffer: audioBuffer,
                    sourceNode: null, // Source node is created on playback
                    gainNode: gainNode,
                    panNode: panNode,
                    currentVolume: initialVolume, // Store the initial volume as the current desired volume
                    currentPan: initialPan, // Store the initial pan as the current desired pan
                    isMuted: isMuted,
                    isSoloed: isSoloed,
                };

            } catch (e: any) {
                console.error(`[MixingBoard] Error loading or decoding audio for track ${track.id}:`, e);
                // Return null or an object indicating failure for this specific track
                return { trackId: track.id, error: `Failed to load audio: ${e.message}` };
            }
        });

        // Wait for all tracks to load and decode
        const results = await Promise.allSettled(trackPromises);

        const loadedTracks: TrackAudioData[] = [];
        let maxDuration = 0;

        results.forEach(result => {
            if (result.status === 'fulfilled' && result.value && !('error' in result.value)) {
                loadedTracks.push(result.value as TrackAudioData);
                // Find the duration of the longest track
                if (result.value.buffer.duration > maxDuration) {
                    maxDuration = result.value.buffer.duration;
                }
            } else if (result.status === 'rejected') {
                 // Log rejected promises explicitly
                 console.error("[MixingBoard] Promise rejected during audio loading:", result.reason);
            }
            // Errors for individual tracks are already logged inside the map
        });

        setTrackAudioData(loadedTracks); // Update state with successfully loaded tracks
        setDuration(maxDuration); // Set the total duration
        setIsAudioLoading(false); // End audio loading state

        if (loadedTracks.length > 0) {
             // --- AFTER tracks are loaded and state is updated, attempt to load saved settings ---
             // Only attempt if we have a session and versionId
             if (session?.user?.id && versionId) {
                 // Use a timeout to ensure the state update (setTrackAudioData) has potentially rendered
                 // or at least the state is fully updated before trying to apply settings.
                 // This might not always be necessary but can help with timing issues.
                 setTimeout(() => loadSavedSettings(versionId, loadedTracks), 0);
             } else {
                  console.log("[MixingBoard] Skipping loading saved settings: No session or versionId.");
                  // If no settings are loaded, ensure default/initial settings are applied to nodes
                  // This is already handled during track node creation in the map loop above.
             }
             // --- End load saved settings attempt ---
        }


        if (loadedTracks.length === 0 && tracks.length > 0) {
            setAudioError("Failed to load any audio tracks.");
        } else if (loadedTracks.length < tracks.length) {
             setAudioError(`Successfully loaded ${loadedTracks.length}/${tracks.length} tracks. Some tracks failed to load.`);
        } else {
            setAudioError(null); // Clear audio errors if all loaded successfully
        }


    }, [audioContextRef, masterGainNodeRef, session?.user?.id, loadSavedSettings]); // Dependencies: refs, session user id, loadSavedSettings


    // --- Fetch Song Details ---
    // This function now calls loadAudioTracks
    const fetchSongDetails = useCallback(async () => {
        if (!songId) {
            console.log("[MixingBoard] fetchSongDetails: songId is not available.");
            setIsLoading(false); // Ensure loading is false if songId is null initially
             setError("Song ID is missing from URL."); // Handle missing songId
            return;
        }

        setIsLoading(true); // Start loading for initial fetch
        setError(null);
        setAudioError(null); // Clear audio errors on re-fetch
        setSettingsError(null); // Clear settings errors on re-fetch
        setDownloadMixError(null); // Clear download errors on re-fetch
        setIsResettingMix(false);


        console.log(`[MixingBoard] Calling API for song details: /api/songs/${songId}`);

        try {
            // Call the GET /api/songs/[songId] API route
            const response = await fetch(`/api/songs/${songId}`);
            const apiResponseData = await response.json(); // Get the API response data

            if (!response.ok) {
                 console.error('[MixingBoard] API Error fetching song details:', apiResponseData);
                 if (response.status === 403 || response.status === 401) {
                      throw new Error(apiResponseData.message || "Unauthorized to access this song.");
                 }
                 if (response.status === 404) {
                      throw new Error(apiResponseData.message || "Song not found.");
                 }
                throw new Error(apiResponseData.message || response.statusText || 'Failed to fetch song details');
            }

            // Extract the actual song object from the nested response data (if your API nests it)
            const fetchedSong = apiResponseData.song || apiResponseData; // Handle both nested and direct response

            if (!fetchedSong) {
                 throw new Error("Song data not found in the API response.");
            }

            console.log("[MixingBoard] Fetched song details:", fetchedSong);
             // Cast to the expected type including relations
            const songDataWithRelations: Song & { versions: (SongVersion & { tracks: Track[] })[]; album: Album & { band: Band }; } = fetchedSong;


            setSongDetails(songDataWithRelations); // Store full details

            // Proceed to load audio tracks if songDetails and versions/tracks are available
            if (songDataWithRelations.versions && songDataWithRelations.versions.length > 0) {
                // For simplicity, let's load tracks from the first version
                const firstVersionTracks = songDataWithRelations.versions[0].tracks;
                const firstVersionId = songDataWithRelations.versions[0].id; // Get the version ID
                if (firstVersionTracks && firstVersionTracks.length > 0) {
                    console.log(`[MixingBoard] Found ${firstVersionTracks.length} tracks in the first version. Loading audio...`);
                    loadAudioTracks(firstVersionTracks, firstVersionId); // Call the audio loading function, passing versionId
                } else {
                     console.log("[MixingBoard] First version has no tracks.");
                     setTrackAudioData([]); // Ensure track audio data is empty
                     setIsAudioLoading(false); // Stop audio loading state
                }
            } else {
                 console.log("[MixingBoard] No versions found for this song.");
                 setTrackAudioData([]); // Ensure track audio data is empty
                 setIsAudioLoading(false); // Stop audio loading state
            }


        } catch (err: any) {
            console.error("[MixingBoard] Error fetching song details:", err);
            setError(`Could not load song details: ${err.message || 'An unknown error occurred'}`);
            setSongDetails(null);
            setTrackAudioData([]); // Clear track audio data on error
            setIsAudioLoading(false); // Stop audio loading state
        } finally {
            setIsLoading(false); // End loading after initial fetch
        }
    }, [songId, loadAudioTracks, setIsResettingMix]); // Dependency: Re-run fetch when songId changes, depends on loadAudioTracks


    // --- Effect to Call fetchSongDetails on component mount or songId change ---
    useEffect(() => {
        console.log("[MixingBoard] useEffect triggered. songId:", songId);
        if (songId) {
            fetchSongDetails();
        } else {
             console.log("[MixingBoard] useEffect: songId is not yet available.");
        }
    }, [songId, fetchSongDetails]);


    // --- Playback Control Functions (Corrected Order) ---

    // 1. Declare pausePlayback first
    const pausePlayback = useCallback(() => {
        if (!isPlaying) {
             console.log("[MixingBoard] Playback is not in progress.");
             return;
        }
        if (!audioContextRef.current) {
             console.error("[MixingBoard] Cannot pause playback: AudioContext not initialized.");
             return;
        }

        console.log("[MixingBoard] Pausing playback...");
        const audioContext = audioContextRef.current;

        // Stop all source nodes
        trackAudioData.forEach(trackData => {
            if (trackData.sourceNode) {
                try {
                    trackData.sourceNode.stop();
                    trackData.sourceNode.disconnect(); // Disconnect after stopping
                } catch (e) {
                    console.warn("[MixingBoard] Error stopping source node during pause:", e);
                }
                // Clear the source node reference as it's no longer valid after stopping
                trackData.sourceNode = null;
            }
        });

        // Calculate the time elapsed since playback started
        const elapsed = audioContext.currentTime - startTimeRef.current + pauseTimeRef.current;

        // Store the current playback position
        pauseTimeRef.current = elapsed;
        startTimeRef.current = 0; // Reset start time

        setIsPlaying(false); // Set playback state

        // Cancel the animation loop
        if (animationFrameIdRef.current) {
            cancelAnimationFrame(animationFrameIdRef.current);
            animationFrameIdRef.current = null;
        }

        // Optional: Update currentTime one last time to reflect the exact pause time
        setCurrentTime(pauseTimeRef.current);

    }, [trackAudioData, isPlaying]); // Dependencies: trackAudioData, isPlaying

    // 2. Declare updateCurrentTime (calls pausePlayback)
    const updateCurrentTime = useCallback(() => {
        if (!audioContextRef.current || !isPlaying) {
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
                animationFrameIdRef.current = null;
            }
            return;
        }

        const audioContext = audioContextRef.current;
        // Calculate elapsed time based on current context time, start time, and pause offset
        const elapsed = audioContext.currentTime - startTimeRef.current + pauseTimeRef.current;

        // Update the state
        setCurrentTime(elapsed);

        // Request the next animation frame
        animationFrameIdRef.current = requestAnimationFrame(updateCurrentTime);

        // Stop playback if elapsed time exceeds duration
        if (elapsed >= duration && duration > 0) {
            console.log("[MixingBoard] Playback reached end of duration.");
            pausePlayback(); // Pause when duration is reached
            setCurrentTime(duration); // Set current time to exact duration
        }

    }, [isPlaying, duration, pausePlayback]); // Dependencies: isPlaying, duration, pausePlayback


    // 3. Declare startPlayback (calls pausePlayback and updateCurrentTime)
    const startPlayback = useCallback(() => {
        if (!audioContextRef.current || !masterGainNodeRef.current) {
            console.error("[MixingBoard] Cannot start playback: AudioContext or Master Gain Node not initialized.");
            setAudioError("Audio system not ready.");
            return;
        }
        if (trackAudioData.length === 0) {
             console.warn("[MixingBoard] Cannot start playback: No tracks loaded.");
             setAudioError("No tracks loaded for playback.");
             return;
        }
        if (isPlaying) {
             console.log("[MixingBoard] Playback already in progress.");
             return;
        }

        console.log("[MixingBoard] Starting playback...");
        const audioContext = audioContextRef.current;
        const offset = pauseTimeRef.current; // Start from paused time (0 if not paused before)

        // Ensure context is running (might be suspended initially by browsers)
        if (audioContext.state === 'suspended') {
            audioContext.resume().catch(e => console.error("Error resuming AudioContext:", e));
        }

        // Create and start new source nodes for each track
        const newTrackAudioData = trackAudioData.map(trackData => {
            // Stop any existing source node if it somehow exists (shouldn't happen if isPlaying is false)
            if (trackData.sourceNode) {
                try {
                    trackData.sourceNode.stop();
                    trackData.sourceNode.disconnect();
                } catch (e) {
                    console.warn("[MixingBoard] Error stopping existing source node:", e);
                }
            }

            const sourceNode = audioContext.createBufferSource();
            sourceNode.buffer = trackData.buffer; // Assign the decoded buffer

            // Connect source node to the track's gain node
            sourceNode.connect(trackData.gainNode);

            // Start playback from the calculated offset
            sourceNode.start(0, offset); // start(when, offset)

            // Add event listener to detect when the track finishes
            sourceNode.onended = () => {
                 console.log(`[MixingBoard] Track ${trackData.trackId} playback ended.`);
                 // If this was the last track to end, stop overall playback
                 // A more robust check is needed here to see if ALL playing tracks have ended.
                 // For simplicity, let's just check if the longest track's duration is reached.
                 const elapsed = audioContext.currentTime - startTimeRef.current + pauseTimeRef.current;
                 if (elapsed >= duration - 0.1) { // Allow small floating point difference
                      console.log("[MixingBoard] All tracks likely finished. Stopping playback.");
                      // Use a timeout to ensure the state update happens after all onended events fire
                      setTimeout(() => pausePlayback(), 50); // <-- pausePlayback is now declared
                 }
            };

            // Return updated track data with the new source node
            return { ...trackData, sourceNode: sourceNode };
        });

        // Update state with new source nodes
        setTrackAudioData(newTrackAudioData); // This state update is crucial for the onended logic to work with the latest source nodes

        // Record the time playback started relative to the audio context's timeline
        startTimeRef.current = audioContext.currentTime;
        pauseTimeRef.current = offset; // Store the offset we started from

        setIsPlaying(true); // Set playback state

        // Start the animation loop to update currentTime display
        updateCurrentTime(); // <-- updateCurrentTime is now declared

    }, [trackAudioData, isPlaying, duration, pausePlayback, updateCurrentTime]); // Dependencies: trackAudioData, isPlaying, duration, pausePlayback, updateCurrentTime


    // 4. Declare seekPlayback (calls pausePlayback and startPlayback)
    const seekPlayback = useCallback((timeInSeconds: number) => {
        if (!audioContextRef.current || !masterGainNodeRef.current) {
             console.error("[MixingBoard] Cannot seek: Audio system not ready.");
             setAudioError("Audio system not ready.");
             return;
        }
         if (trackAudioData.length === 0) {
             console.warn("[MixingBoard] Cannot seek: No tracks loaded.");
             setAudioError("No tracks loaded for seeking.");
             return;
         }

        console.log(`[MixingBoard] Seeking to: ${timeInSeconds}s`);
        const audioContext = audioContextRef.current;

        // Pause playback first if currently playing
        const wasPlaying = isPlaying;
        if (wasPlaying) {
            pausePlayback(); // This will stop sources and update pauseTimeRef
        }

        // Set the new pause time
        pauseTimeRef.current = timeInSeconds;
        setCurrentTime(timeInSeconds); // Immediately update UI

        // If it was playing, restart playback from the new seek position
        if (wasPlaying) {
            // Use a small timeout to ensure state updates from pausePlayback are processed
            setTimeout(() => startPlayback(), 50);
        }

    }, [trackAudioData, isPlaying, pausePlayback, startPlayback]); // Dependencies: trackAudioData, isPlaying, pausePlayback, startPlayback


    // Effect to start/stop the animation loop when isPlaying changes
    useEffect(() => {
        if (isPlaying) {
            console.log("[MixingBoard] Starting time update loop.");
            animationFrameIdRef.current = requestAnimationFrame(updateCurrentTime);
        } else {
            console.log("[MixingBoard] Stopping time update loop.");
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
                animationFrameIdRef.current = null;
            }
        };

        // Cleanup function for the effect
        return () => {
            console.log("[MixingBoard] Cleanup effect: Cancelling time update loop.");
            if (animationFrameIdRef.current) {
                cancelAnimationFrame(animationFrameIdRef.current);
            }
        };
    }, [isPlaying, updateCurrentTime]); // Dependencies: isPlaying, updateCurrentTime


    // --- Mixing Control Handlers (Master Volume - remains here) ---

    const handleMasterVolumeChange = useCallback((volume: number) => {
        if (masterGainNodeRef.current) {
            // Ensure volume is within the valid range [0, 1]
            masterGainNodeRef.current.gain.value = Math.max(0, Math.min(1, volume));
            // If you had a state variable for master volume, update it here
            // setMasterVolume(volume); // You might want to add a state for master volume to save it
        }
    }, []); // No dependencies needed if only modifying ref


    // --- Track-specific mixing handlers MOVED to TracklistWrapper ---
    // These handlers are passed down to TracklistWrapper and update trackAudioData state
    // The state updates in TracklistWrapper will trigger re-renders and gain application


    // --- Handle Delete Track (Remains here, but needs to trigger gain re-calculation) ---
    const handleDeleteTrack = useCallback(async (trackId: string) => {
        if (!confirm("Are you sure you want to delete this track? This cannot be undone.")) {
            return; // User cancelled
        }

        console.log(`[MixingBoard] Attempting to delete track: ${trackId}`);
        // Optional: Set a flag on the specific track in trackAudioData for UI feedback (e.g., dimming)
        setTrackAudioData(prevData => prevData.map(t => t.trackId === trackId ? { ...t, isDeleting: true } as TrackAudioData : t)); // Cast back to TrackAudioData


        setAudioError(null); // Clear previous audio errors
        setError(null); // Clear general errors
        setSaveSettingsError(null); // Clear save settings errors
        setDownloadMixError(null); // Clear download errors

        try {
            // Call the DELETE /api/tracks/[trackId] API route
            const response = await fetch(`/api/tracks/${trackId}`, {
                method: 'DELETE',
            });

            // Check for non-OK response status first
            if (!response.ok) {
                 const errorData = await response.json(); // Try to parse error response
                 console.error('[MixingBoard] API Error deleting track:', errorData);
                 throw new Error(errorData.message || `Failed to delete track (Status: ${response.status})`);
            }

            // If response is OK, parse the data (optional, API might return success message)
            const data = await response.json();
            console.log(`[MixingBoard] Track ${trackId} deleted successfully.`, data);


            // --- Stop and Disconnect the deleted track's audio nodes ---
            setTrackAudioData(prevData => {
                 const trackToDelete = prevData.find(t => t.trackId === trackId);
                 if (trackToDelete) {
                      if (trackToDelete.sourceNode) {
                           try {
                                trackToDelete.sourceNode.stop();
                                trackToDelete.sourceNode.disconnect();
                           } catch (e) {
                                console.warn("[MixingBoard] Error stopping/disconnecting source node of deleted track:", e);
                           }
                      }
                       trackToDelete.gainNode.disconnect();
                       trackToDelete.panNode.disconnect();
                       console.log(`[MixingBoard] Disconnected audio nodes for deleted track ${trackId}.`);
                 }
                 // Return the state filtered to remove the deleted track
                 const remainingTracks = prevData.filter(track => track.trackId !== trackId);

                 // --- Update the global soloedTrackIds set based on the remaining tracks ---
                 const newSoloedSet = new Set<string>();
                 remainingTracks.forEach(track => {
                     if (track.isSoloed) {
                         newSoloedSet.add(track.trackId);
                     }
                 });
                 setSoloedTrackIds(newSoloedSet); // Update the global soloed state

                 // Note: applyEffectiveGainToTracks is now in TracklistWrapper.
                 // The state update (setTrackAudioData and setSoloedTrackIds) will trigger
                 // TracklistWrapper to re-render, and its internal logic will apply the gains.
                 // No direct call to applyEffectiveGainToTracks is needed here anymore.

                 return remainingTracks; // Return the filtered state
            });
            // --- End Stop and Disconnect and State Update ---


            // Optional: Re-evaluate the overall duration if the longest track was deleted
            // This is complex, might require finding the new longest track duration from the remaining tracks.
            // For simplicity, you might just leave the duration as is or trigger a re-fetch of songDetails.


            // Optional: Show a temporary success message
            // alert("Track deleted successfully!");


        } catch (err: any) {
            console.error("[MixingBoard] Error deleting track:", err);
            setAudioError(`Error deleting track: ${err.message || 'An unknown error occurred.'}`);
             // Reset isDeleting flag on error if you added it
             setTrackAudioData(prevData => prevData.map(t => t.trackId === trackId ? { ...t, isDeleting: false } as TrackAudioData : t));

        }
        // Note: isSaving state is for overall form submission, not individual track deletes
    }, [setTrackAudioData, setSongDetails, setSoloedTrackIds, setAudioError, setError, setSaveSettingsError, setDownloadMixError]); // Dependencies: setters, setSongDetails

    // --- Save Mix Settings Function ---
    const handleSaveMix = useCallback(async () => {
         if (!session?.user?.id || !songDetails?.versions?.[0]?.id || trackAudioData.length === 0 || !masterGainNodeRef.current) {
              console.warn("[MixingBoard] Cannot save mix: Prerequisites not met (session, version, tracks, master gain node).");
              setSaveSettingsError("Cannot save mix: Audio system not ready or no tracks loaded.");
              return;
         }

         setIsSavingSettings(true);
         setSaveSettingsError(null);
         setSaveSettingsSuccess(null);
         setDownloadMixError(null); // Clear download errors

         const versionId = songDetails.versions[0].id;
         const currentMasterVolume = masterGainNodeRef.current.gain.value;

         // Collect current track settings from trackAudioData state
         const currentTrackSettings = trackAudioData.map(track => ({
              trackId: track.trackId,
              volume: track.currentVolume,
              pan: track.currentPan,
              isMuted: track.isMuted,
              isSoloed: track.isSoloed,
              // Include other track settings here (e.g., EQ)
         }));

         console.log(`[MixingBoard] Attempting to save mix settings for version ${versionId} and user ${session.user.id}`);
         console.log("[MixingBoard] Settings to save:", { masterVolume: currentMasterVolume, trackSettingsCount: currentTrackSettings.length });


         try {
             const response = await fetch(`/api/songs/${songId}/versions/${versionId}/settings`, {
                 method: 'PUT',
                 headers: {
                     'Content-Type': 'application/json',
                 },
                 body: JSON.stringify({
                     masterVolume: currentMasterVolume,
                     trackSettings: currentTrackSettings,
                 }),
             });

             const data = await response.json();

             if (!response.ok) {
                 console.error('[MixingBoard] API Error saving mix settings:', data);
                 throw new Error(data.message || response.statusText || 'Failed to save mix settings');
             }

             console.log("[MixingBoard] Mix settings saved successfully:", data.settings);
             setSaveSettingsSuccess(data.message || "Mix settings saved successfully!");

         } catch (err: any) {
             console.error("[MixingBoard] Error saving mix settings:", err);
             setSaveSettingsError(`Could not save mix settings: ${err.message || 'An unknown error occurred'}`);
         } finally {
             setIsSavingSettings(false);
         }

    }, [session?.user?.id, songDetails?.versions, trackAudioData, masterGainNodeRef, songId]); // Dependencies: session, songDetails (for versionId), trackAudioData, masterGainNodeRef, songId

    // --- Handle Download Mix Function ---
    const handleDownloadMix = useCallback(async () => {
         if (!songDetails?.versions?.[0]?.id || trackAudioData.length === 0 || !masterGainNodeRef.current || isPlaying) {
              console.warn("[MixingBoard] Cannot download mix: Prerequisites not met (version, tracks, master gain node, not playing).");
              setDownloadMixError("Cannot download mix: Audio system not ready, no tracks loaded, or playback is active.");
              return;
         }

         setIsDownloadingMix(true);
         setDownloadMixError(null);

         const versionId = songDetails.versions[0].id;
         const songName = songDetails.name; // Get song name for filename
         const currentMasterVolume = masterGainNodeRef.current.gain.value;

         // Collect current track settings from trackAudioData state
         const currentTrackSettings = trackAudioData.map(track => ({
              trackId: track.trackId,
              volume: track.currentVolume,
              pan: track.currentPan,
              isMuted: track.isMuted,
              isSoloed: track.isSoloed,
              // Include other track settings here (e.g., EQ)
         }));

         console.log(`[MixingBoard] Attempting to download mix for version ${versionId}`);
         console.log("[MixingBoard] Settings to send for download:", { masterVolume: currentMasterVolume, trackSettingsCount: currentTrackSettings.length });


         try {
             // Call the new download API route (using POST to send settings)
             const response = await fetch(`/api/songs/${songId}/versions/${versionId}/download`, {
                 method: 'POST', // Use POST to send the settings in the body
                 headers: {
                     'Content-Type': 'application/json',
                 },
                 body: JSON.stringify({
                     masterVolume: currentMasterVolume,
                     trackSettings: currentTrackSettings,
                 }),
             });

             // Check for non-OK response status first
             if (!response.ok) {
                 // If the response is not OK, try to parse it as JSON to get an error message
                 const errorData = await response.json().catch(() => ({ message: 'Unknown error during download preparation' })); // Catch JSON parsing errors
                 console.error('[MixingBoard] API Error preparing download:', errorData);
                 throw new Error(errorData.message || response.statusText || `Failed to prepare download (Status: ${response.status})`);
             }

             // If the response is OK, it should be the audio file blob
             console.log("[MixingBoard] Download preparation successful. Receiving audio blob...");
             const audioBlob = await response.blob(); // Get the response as a Blob

             // Create a download link
             const url = window.URL.createObjectURL(audioBlob);
             const a = document.createElement('a');
             a.style.display = 'none';
             a.href = url;
             // Suggest a filename (e.g., SongName-Mixed.mp3)
             a.download = `${songName || 'MixedSong'}-Mixed.mp3`; // Use song name if available

             // Append the link to the body and click it to trigger download
             document.body.appendChild(a);
             a.click();

             // Clean up the URL object and the link element
             window.URL.revokeObjectURL(url);
             document.body.removeChild(a);

             console.log("[MixingBoard] Download initiated.");

         } catch (err: any) {
             console.error("[MixingBoard] Error initiating download:", err);
             setDownloadMixError(`Could not prepare download: ${err.message || 'An unknown error occurred'}`);
         } finally {
             setIsDownloadingMix(false);
         }
    }, [songDetails?.versions, trackAudioData, masterGainNodeRef, isPlaying, songId, songDetails?.name]); // Dependencies: songDetails (for versionId and name), trackAudioData, masterGainNodeRef, isPlaying, songId

    // --- Handle Reset Mix Function ---
    const handleResetMix = useCallback(() => {
        if (trackAudioData.length === 0) {
            console.warn("[MixingBoard] Cannot reset mix: No tracks loaded.");
            // Optionally show a message to the user
            return;
        }

        setIsResettingMix(true);
        setSaveSettingsSuccess(null); // Clear success messages
        setSaveSettingsError(null); // Clear error messages
        setDownloadMixError(null); // Clear download errors
        setAudioError(null); // Clear audio errors


        console.log("[MixingBoard] Resetting mix settings...");

        // Create a new array with reset settings
        const resetTracks = trackAudioData.map(track => {
            // Reset volume to 1.0, pan to 0.0, mute/solo to false
            const newVolume = 1.0;
            const newPan = 0.0;
            const newIsMuted = false;
            const newIsSoloed = false;

            // Apply reset values directly to audio nodes
            track.gainNode.gain.value = newVolume;
            if ('pan' in track.panNode) {
                 track.panNode.pan.value = newPan;
            } else {
                 track.panNode.positionX.value = newPan;
            }

            // Return the updated track data object for state
            return {
                ...track,
                currentVolume: newVolume,
                currentPan: newPan,
                isMuted: newIsMuted,
                isSoloed: newIsSoloed,
            };
        });

        // Reset master volume to 1.0
        if (masterGainNodeRef.current) {
            masterGainNodeRef.current.gain.value = 1.0;
             // If you had a state for master volume, reset it here too
             // setMasterVolume(1.0);
        }

        // Reset global solo state
        setSoloedTrackIds(new Set());

        // Update the trackAudioData state with the reset tracks
        setTrackAudioData(resetTracks);

        console.log("[MixingBoard] Mix settings reset to default.");
        setIsResettingMix(false); // End resetting state

        // Note: applyEffectiveGainToTracks is implicitly handled by the state update
        // and the direct node updates above. The TracklistWrapper will re-render.

    }, [trackAudioData, setTrackAudioData, masterGainNodeRef, setSoloedTrackIds, setSaveSettingsSuccess, setSaveSettingsError, setDownloadMixError, setAudioError]); // Dependencies: state and setter, refs, other setters


    // --- Render Logic ---
    // Show loading, error, not found states
    if (isLoading || isAudioLoading || isSettingsLoading) {
        return (
            <div className="container mx-auto p-8 text-white text-center">
                <p>{isLoading ? 'Loading song details...' : isAudioLoading ? 'Loading audio tracks...' : 'Loading saved settings...'}</p>
                 {/* Optional: Add a spinner or progress indicator */}
            </div>
        );
    }

    if (error || audioError || settingsError || downloadMixError) { // Include downloadMixError here
         return (
             <div className="container mx-auto p-8 text-red-500 text-center">
                 <p>Error: {error || audioError || settingsError || downloadMixError}</p> {/* Display download error */}
                  <div className="mt-4">
                      {/* Provide a link back to the album if songDetails are available, otherwise dashboard */}
                      {songDetails?.album?.id ? (
                          <Link href={`/bands/${songDetails.album.band.id}/albums/${songDetails.album.id}`} className="text-blue-400 hover:underline mr-4">Back to Album</Link>
                      ) : (
                          <Link href="/dashboard" className="text-blue-400 hover:underline mr-4">Back to Dashboard</Link>
                      )}
                      {/* Add a button to retry fetching if it was a temporary error? */}
                       <button onClick={fetchSongDetails} className="text-blue-400 hover:underline">Retry</button>
                 </div>
             </div>
         );
    }

    if (!songDetails) {
         return (
              <div className="container mx-auto p-8 text-yellow-500 text-center">
                  <p>Song not found.</p>
                   <div className="mt-4">
                       {/* Use IDs from params or fallback */}
                       <Link href={`/bands/${bandId}/albums/${albumId}`} className="text-blue-400 hover:underline mr-4">Back to Album</Link>
                       <Link href="/dashboard" className="text-blue-400 hover:underline">Back to Dashboard</Link>
                   </div>
              </div>
         );
    }

     // Get the tracks from the first version for display and control
     // Ensure songDetails.versions[0] and songDetails.versions[0].tracks exist before accessing
     const currentVersionTracks = songDetails.versions?.[0]?.tracks || [];
     const isAnyTrackSoloed = soloedTrackIds.size > 0;


    return (
        <div className="container mx-auto p-4 text-white pb-20"> {/* Add padding bottom for control bar */}
            {/* Navigation links */}
             <div className="mb-6 flex space-x-4">
                  {/* Link back to the dashboard */}
                  <Link href="/dashboard" className="text-blue-400 hover:underline">
                     Back to Dashboard
                 </Link>

                 {/* Link back to the album page
                 {songDetails.album ? (
                     <Link href={`/bands/${songDetails.album.band.id}/albums/${songDetails.album.id}`} className="text-blue-400 hover:underline">
                         Back to Album ({songDetails.album.name})
                     </Link>
                 ) : (
                      // Fallback link if album details not available somehow
                      <Link href={`/bands/${bandId}/albums/${albumId}`} className="text-blue-400 hover:underline">Back to Album</Link>
                 )} */}

                 {/* Link to Edit Song Page */}
                  <Link
                      href={`/bands/${bandId}/albums/${albumId}/songs/${songId}/edit`}
                      className="text-yellow-400 hover:underline"
                  >
                       Edit Song
                   </Link>
             </div>


            {/* Display Names in Headings */}
            <h1 className="text-2xl font-bold mb-2">Mixing Board: {songDetails.name}</h1>
            <p className="text-lg text-gray-400 mb-4">
                 From Album: {songDetails.album?.name} by Band: {songDetails.album?.band?.name} {/* Use optional chaining */}
            </p>

             {songDetails.versions && songDetails.versions.length > 0 && (
                 <p className="text-md text-gray-500 mb-6">Version: {songDetails.versions[0].name}</p>
             )}

            {/* Save/Load Settings Messages */}
            {saveSettingsError && (
                 <div className="bg-red-800 p-3 rounded-lg mb-4 text-red-200">
                     {saveSettingsError}
                 </div>
             )}
             {saveSettingsSuccess && (
                 <div className="bg-green-800 p-3 rounded-lg mb-4 text-green-200">
                      {saveSettingsSuccess}
                  </div>
             )}
             {/* Download Mix Error Message */}
             {downloadMixError && (
                  <div className="bg-red-800 p-3 rounded-lg mb-4 text-red-200">
                      {downloadMixError}
                  </div>
              )}
            {/* End Save/Load Settings Messages */}


            {/* Track Controls Section */}
            <div className="bg-gray-800 p-6 rounded-lg shadow-xl">
                <h2 className="text-xl font-semibold mb-4">Tracks:</h2>

                 {/* Check if trackAudioData is loaded and available */}
                 {trackAudioData.length === 0 ? (
                     <p className="text-gray-400">No audio tracks loaded for this version.</p>
                 ) : (
                     // --- Render the TracklistWrapper component ---
                     <TracklistWrapper
                         trackAudioData={trackAudioData}
                         setTrackAudioData={setTrackAudioData} // Pass the setter
                         soloedTrackIds={soloedTrackIds}
                         setSoloedTrackIds={setSoloedTrackIds} // Pass the setter
                         // Pass global playback state and handlers
                         currentTime={currentTime}
                         duration={duration}
                         onSeek={seekPlayback} // Pass the seek handler

                         onDeleteTrack={handleDeleteTrack} // Pass the delete handler
                     />
                     // --- End Render TracklistWrapper ---
                 )}

            </div>


             {/* Render the MixingControlBar component */}
             {/* Only render if songDetails are available and audio is not loading/error, AND tracks were successfully loaded */}
             {songDetails && !isAudioLoading && !audioError && trackAudioData.length > 0 && (
                  <MixingControlBar
                      songName={songDetails.name}
                      albumName={songDetails.album?.name || 'N/A'} // Use optional chaining and fallback
                      bandName={songDetails.album?.band?.name || 'N/A'} // Use optional chaining and fallback
                      // Pass playback state and handlers down
                      isPlaying={isPlaying}
                      currentTime={currentTime}
                      duration={duration}
                      masterVolume={masterGainNodeRef.current?.gain.value ?? 1.0} // Pass actual master volume
                      onPlayPause={isPlaying ? pausePlayback : startPlayback} // Pass appropriate handler
                      onSeek={seekPlayback}
                      onMasterVolumeChange={handleMasterVolumeChange}
                      isAudioLoading={isAudioLoading} // Pass loading state
                      trackAudioData={trackAudioData} // Pass trackAudioData to MixingControlBar
                      // Pass save mix handler and state
                      onSaveMix={handleSaveMix}
                      isSavingMix={isSavingSettings}
                      // Pass download mix handler and state
                      onDownloadMix={handleDownloadMix}
                      isDownloadingMix={isDownloadingMix}
                      // Pass reset mix handler and state
                      onResetMix={handleResetMix}
                      isResettingMix={isResettingMix}
                  />
             )}
             {/* --- End Render MixingControlBar --- */}

        </div>
    );
}
