'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { TrackStrip } from './TrackStrip';
import { createAudioContext, loadAudioFile } from '@/lib/web-audio';
import { SongData, SavedSettings, TrackSettings } from '@/types';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

interface MixingBoardProps {
  songData: SongData;
}

interface TrackState {
  sourceNode: AudioBufferSourceNode | null;
  gainNode: GainNode;
  pannerNode: StereoPannerNode;
  buffer: AudioBuffer;
  isMuted: boolean;
  isSoloed: boolean;
  volume: number;
  pan: number;
}

const playingSources = new Set<AudioBufferSourceNode>();

// const masterVolumeUiRef = useRef<number>(1);

// Helper function to format time (seconds to mm:ss)
const formatTime = (timeInSeconds: number): string => {
  if (isNaN(timeInSeconds) || timeInSeconds < 0) {
    return '0:00';
  }
  const minutes = Math.floor(timeInSeconds / 60);
  const seconds = Math.floor(timeInSeconds % 60);
  const formattedSeconds = seconds < 10 ? `0${seconds}` : seconds;
  return `${minutes}:${formattedSeconds}`;
};

export const MixingBoard: React.FC<MixingBoardProps> = ({ songData }) => {
  const { data: session, status } = useSession();
  const currentUserId = session?.user?.id;
  const isAuthenticated = status === 'authenticated';

  const router = useRouter();

  const audioContextRef = useRef<AudioContext | null>(null);
  const trackStatesRef = useRef<Map<string, TrackState>>(new Map());
  const masterGainNodeRef = useRef<GainNode | null>(null);

  // THIS LINE NEEDS TO BE HERE, INSIDE THE COMPONENT FUNCTION:
  const masterVolumeUiRef = useRef<number>(1); // <-- ENSURE THIS LINE IS HERE

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false); // Starts as not loading
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const [isAudioInitialized, setIsAudioInitialized] = useState(false);

  const [masterVolumeUI, setMasterVolumeUI] = useState(1); // State for the slider UI value

  const [comments, setComments] = useState<Comment[]>([]); // State to store comments
  const [commentContent, setCommentContent] = useState(''); // State for new comment input
  const [totalUpvotes, setTotalUpvotes] = useState(0); // State for total upvotes
  const [totalDownvotes, setTotalDownvotes] = useState(0); // State for total downvotes
  const [userVoteType, setUserVoteType] = useState<'UPVOTE' | 'DOWNVOTE' | null>(null); // State for current user's vote

  const [setTrackStateVersion] = useState(0); // Dummy state to trigger re-renders on track state changes

  const [currentTime, setCurrentTime] = useState(0); // State for current playback time (in seconds)
  const [duration, setDuration] = useState(0); // State for total duration (in seconds)

  // Refs to track playback state needed for time calculation
  const playbackStartTimeRef = useRef(0); // The AudioContext time when playback started
  const seekOffsetRef = useRef(0); // The position in the track where playback last started (due to seeking/stopping)

  // Ref for the interval that updates the current time display
  const timeUpdateIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Effect to create AudioContext and Master Gain Node on Mount
  useEffect(() => {
    console.log(
      '[Client] MixingBoard initial useEffect triggered. Status:',
      status,
      'SongData:',
      songData?.id
    );

    if (!songData || status === 'loading') {
      if (status === 'unauthenticated') {
        router.push('/auth/signin?callbackUrl=' + window.location.pathname);
        return;
      }
      console.log('[Client] Waiting for auth status or song data in initial effect...');
      return;
    }

    const cleanupAudio = () => {
      console.log('[Client] Cleaning up audio context and nodes...');
      setIsPlaying(false);
      playingSources.forEach((source) => {
        try {
          if (source && typeof source.stop === 'function') source.stop(0);
        } catch (e) {
          console.warn('[Client] Error stopping source:', e);
        }
      });
      playingSources.clear();
      trackStatesRef.current.forEach((nodes) => {
        if (nodes.sourceNode) nodes.sourceNode.disconnect();
        nodes.pannerNode.disconnect();
        nodes.gainNode.disconnect();
      });
      trackStatesRef.current.clear();
      if (masterGainNodeRef.current) {
        masterGainNodeRef.current.disconnect();
        masterGainNodeRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        const contextToClose = audioContextRef.current;
        setTimeout(() => {
          if (contextToClose.state !== 'closed')
            contextToClose
              .close()
              .catch((e) => console.error('[Client] Error closing AudioContext:', e));
          console.log('[Client] AudioContext closed.');
        }, 100);
      }
      audioContextRef.current = null;
      setIsAudioInitialized(false);
    };

    const effectCleanup = cleanupAudio;

    if (!audioContextRef.current) {
      const audioContext = createAudioContext();
      if (!audioContext) {
        setError('Web Audio API is not supported.');
        return effectCleanup;
      }
      audioContextRef.current = audioContext;
      console.log('[Client] AudioContext created in initial effect.');

      if (!masterGainNodeRef.current) {
        const masterGain = audioContext.createGain();
        masterGain.gain.setValueAtTime(masterVolumeUiRef.current, audioContext.currentTime);
        masterGain.connect(audioContext.destination);
        masterGainNodeRef.current = masterGain;
        console.log('[Client] Master gain node created in initial effect.');
      }
    } else {
      console.log('[Client] AudioContext already exists.');
      if (masterGainNodeRef.current && !masterGainNodeRef.current.numberOfOutputs) {
        masterGainNodeRef.current.connect(audioContextRef.current.destination);
        console.log('[Client] Re-connected master gain node.');
      }
    }

    return effectCleanup;
  }, [songData, status, router]); // Added router dependency

  const updateSoloStates = useCallback(() => {
    if (!audioContextRef.current) return;

    const currentlySoloedTrackIds = Array.from(trackStatesRef.current.entries())
      .filter(([id, state]) => state.isSoloed)
      .map(([id]) => id);

    const isAnyTrackSoloed = currentlySoloedTrackIds.length > 0;

    trackStatesRef.current.forEach((nodes) => {
      const isThisTrackSoloed = nodes.isSoloed;
      const isThisTrackManuallyMuted = nodes.isMuted;

      let targetVolume: number;

      if (isAnyTrackSoloed) {
        if (isThisTrackSoloed) {
          targetVolume = isThisTrackManuallyMuted ? 0 : nodes.volume;
        } else {
          targetVolume = 0;
        }
      } else {
        targetVolume = isThisTrackManuallyMuted ? 0 : nodes.volume;
      }

      nodes.gainNode.gain.cancelScheduledValues(audioContextRef.current!.currentTime);
      nodes.gainNode.gain.setValueAtTime(
        nodes.gainNode.gain.value,
        audioContextRef.current!.currentTime
      );
      nodes.gainNode.gain.linearRampToValueAtTime(
        targetVolume,
        audioContextRef.current!.currentTime + 0.01
      );
    });
    console.log('[Client] Solo states updated.');
  }, []);

  const initAudioAndSettings = useCallback(async () => {
    console.log('[Client] initAudioAndSettings called...');

    if (!audioContextRef.current || !masterGainNodeRef.current) {
      console.error(
        '[Client] Audio context or master node not available during initAudioAndSettings.'
      );
      setError('Audio system not ready.');
      setIsLoading(false);
      return;
    }

    // Reset states and clear refs for a clean initialization
    setIsLoading(true); // Set loading true at the very start of the process
    setError(null);
    setLoadError(null);
    setComments([]); // Clear previous comments
    setTotalUpvotes(0); // Clear previous vote counts
    setUserVoteType(null); // Clear previous user vote
    setCurrentTime(0); // Reset current time
    setDuration(0); // Reset duration

    // Clear previous track states from the ref
    trackStatesRef.current.clear();

    // Ensure context is running (triggered by user gesture like the first Play click)
    if (audioContextRef.current.state === 'suspended') {
      console.log('[Client] Attempting to resume AudioContext from initAudioAndSettings...');
      try {
        await audioContextRef.current.resume();
        console.log('[Client] AudioContext resumed.');
      } catch (e) {
        console.error('[Client] Error resuming AudioContext:', e);
        setError('Could not resume audio playback. Please try again.');
        setIsLoading(false); // Stop loading if resume fails critically
        return; // Exit function if resume fails
      }
    } else {
      console.log('[Client] AudioContext is already running.');
    }

    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---
    // --- STEP 1: Initiate Concurrent Fetches (Settings, Comments, Votes) ---
    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---

    let loadedSettings: SavedSettings | null = null;
    let fetchSettingsPromise = Promise.resolve(); // Start with resolved promise

    if (isAuthenticated && currentUserId && songData.id) {
      console.log(
        `[Client] Authenticated, initiating fetch for saved settings for user ${currentUserId} on song version ${songData.id}...`
      );
      fetchSettingsPromise = fetch(
        `/api/save-mix-settings?userId=${currentUserId}&songVersionId=${songData.id}`
      )
        .then((response) => {
          if (!response.ok) {
            // If response is not ok, still try to parse error data but don't throw yet
            return response.json().then((errorData) => {
              throw new Error(errorData.message || response.statusText);
            });
          }
          return response.json(); // Parse successful response
        })
        .then((data) => {
          if (data.settings) {
            loadedSettings = data.settings;
            console.log('[Client] Settings fetched successfully.');
          } else {
            console.log('[Client] No saved settings found.');
          }
        })
        .catch((err) => {
          console.error('[Client] Error fetching settings:', err);
          setLoadError('Failed to load settings.'); // Set error state for settings
          // Do NOT re-throw, let allSettled handle promise outcome
        });
    } else {
      console.log('[Client] Not authenticated, skipping settings fetch.');
    }

    let fetchCommentsPromise = Promise.resolve(); // Start with resolved promise
    if (songData.id) {
      console.log(`[Client] Initiating fetch for comments for song version ${songData.id}...`);
      fetchCommentsPromise = fetch(`/api/song-versions/${songData.id}/comments`)
        .then((response) => {
          if (!response.ok) throw new Error('Failed to fetch comments');
          return response.json();
        })
        .then((data) => {
          console.log('[Client] Comments fetched successfully:', data.comments.length);
          setComments(data.comments); // Update comments state
        })
        .catch((err) => {
          console.error('[Client] Error fetching comments:', err);
          // Optionally set an error state for comments specifically
        });
    } else {
      console.log('[Client] songData ID not available, skipping comment fetch.');
    }

    // --- Temporary: Skip initial vote fetch via GET ---
    // You would implement a GET /api/votes?songVersionId=... route and fetch here
    // For now, rely on the POST vote response to update counts.
    const fetchVotesPromise = Promise.resolve(); // Assume votes fetch is instant success for now
    if (isAuthenticated && currentUserId && songData.id) {
      console.log('[Client] Initial vote fetch skipped (using temporary logic).');
      // If you had a GET /api/votes route, you'd initiate its fetch promise here
    } else {
      console.log('[Client] Not authenticated, skipping initial vote fetch.');
    }
    // --- End Temporary Skip ---

    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---
    // --- STEP 2: Initiate Audio Track Loading ---
    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---

    console.log(`[Client] Initiating audio track loading for ${songData.tracks.length} tracks...`);
    // Declare the map BEFORE using it
    const newTrackStates = new Map<string, TrackState>(); // Map to store states for the new tracks

    // Create an array of promises for loading and processing each track
    const loadingPromises = songData.tracks.map(async (track) => {
      try {
        console.log(
          `[Client] Loading file for track ${track.id} ("${track.name}"): ${track.fileUrl}`
        );
        // Use the track.fileUrl from the database to load the audio
        const buffer = await loadAudioFile(audioContextRef.current!, track.fileUrl);
        console.log(`[Client] File loaded and decoded for track ${track.id}`);

        // Create new nodes for this track
        const gainNode = audioContextRef.current!.createGain();
        const pannerNode = audioContextRef.current!.createStereoPanner();

        // Connect the nodes: panner -> gain -> master gain node
        pannerNode.connect(gainNode);
        gainNode.connect(masterGainNodeRef.current!);

        // Apply loaded settings for this specific track if they exist, otherwise use defaults
        const trackId = track.id; // Use the track's database ID
        // Use loadedSettings (from the fetchSettingsPromise) here
        const initialVolume = loadedSettings?.trackSettings?.[trackId]?.volume ?? 1;
        const initialPan = loadedSettings?.trackSettings?.[trackId]?.pan ?? 0;
        const initialMuted = loadedSettings?.trackSettings?.[trackId]?.isMuted ?? false;
        const initialSoloed = loadedSettings?.trackSettings?.[trackId]?.isSoloed ?? false;

        // Set initial gain based on volume and mute state
        gainNode.gain.setValueAtTime(
          initialMuted ? 0 : initialVolume,
          audioContextRef.current!.currentTime
        );
        pannerNode.pan.setValueAtTime(initialPan, audioContextRef.current!.currentTime);

        // Store the state for this track using its database ID as the key
        newTrackStates.set(trackId, {
          sourceNode: null, // Source node is created on play
          gainNode,
          pannerNode,
          buffer, // Store the loaded audio buffer
          isMuted: initialMuted,
          isSoloed: initialSoloed,
          volume: initialVolume, // Store the UI volume (0-1)
          pan: initialPan, // Store the UI pan (-1 to 1)
        });

        console.log(`[Client] Nodes created and connected for track: ${track.name} (${trackId})`);

        // Return something to indicate success if needed, though not strictly required by Promise.allSettled
        return true;
      } catch (err) {
        // If loading a single track fails, log the error.
        console.error(`[Client] Failed to load or process track ${track.name} (${track.id}):`, err);
        // Note: We don't set the main 'error' state here directly, as this might
        // block other tracks from trying to load. Promise.allSettled will
        // report the rejection, which we handle later.
        // Consider a separate state for per-track errors if needed.
        throw err; // Re-throw the error so allSettled knows this promise failed
      }
    });

    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---
    // --- STEP 3: Wait for ALL promises to settle ---
    // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---

    console.log(
      '[Client] Waiting for all loading/fetching promises to settle (settings, comments, votes, audio tracks)...'
    );
    try {
      // Wait for the initial fetches (settings, comments, votes) AND audio loading to finish
      const results = await Promise.allSettled([
        fetchSettingsPromise, // Wait for settings fetch outcome
        fetchCommentsPromise, // Wait for comments fetch outcome
        fetchVotesPromise, // Wait for votes fetch outcome
        ...loadingPromises, // Wait for all audio track loading outcomes
      ]);

      console.log('[Client] All promises settled. Processing results...');
      // You can check results[0], results[1], results[2] for fetch outcomes
      // and results[3...] for audio loading outcomes if needed for more granular error reporting.

      // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---
      // --- STEP 4: Finalize State and UI Updates ---
      // --- --- --- --- --- --- --- --- --- --- --- --- --- --- ---

      // Check for critical errors that should block initialization
      // If settings failed to load critically, or any audio track loading promise was rejected:
      const audioLoadFailed = results.slice(3).some((result) => result.status === 'rejected'); // Check promises from index 3 onwards

      if (loadError || audioLoadFailed) {
        // Check if settings load failed or any audio track failed
        console.warn('[Client] Audio initialization partially failed due to errors in promises.');
        setError(error || loadError || 'One or more tracks failed to load.'); // Set a general error message if none already
        setIsAudioInitialized(false); // Ensure this is false if there were errors
        // Do NOT update trackStatesRef.current with potentially incomplete newTrackStates
      } else {
        // If we reach here, settings loaded (or were skipped) and all audio promises settled successfully
        trackStatesRef.current = newTrackStates; // Update the ref with the successfully created track states
        console.log('[Client] Track states updated from successful promises.');
        setTrackStateVersion((prev: number) => prev + 1); // Trigger a re-render after updating ref from load
        // Calculate the total duration based on the longest loaded track (only from fulfilled promises)
        let maxDuration = 0;
        results.slice(3).forEach((result) => {
          // Iterate only over audio loading results
          if (result.status === 'fulfilled') {
            // Only consider successful loads
            // const trackState = newTrackStates.get(result.value.id); // Access track state by ID (assuming promise result includes ID)
            // Note: The Promise result currently is `true`. We need access to the buffer duration.
            // A better way is to iterate over newTrackStates map after it's populated.
            // Let's calculate duration from newTrackStates *after* setting trackStatesRef.current
          }
        });

        // Recalculate duration from the populated trackStatesRef.current
        trackStatesRef.current.forEach((state) => {
          if (state.buffer && state.buffer.duration > maxDuration) {
            maxDuration = state.buffer.duration;
          }
        });

        if (maxDuration > 0) {
          setDuration(maxDuration); // Set the state with the calculated duration
          console.log('[Client] Calculated total duration:', maxDuration.toFixed(2), 'seconds.');
        } else if (trackStatesRef.current.size > 0) {
          // If there are track states but duration is 0, something is wrong
          console.error('[Client] Could not determine duration from loaded tracks.');
          setError(error || 'Could not determine mix duration.');
        }

        // Apply initial master volume after track setup
        if (masterGainNodeRef.current) {
          // Use loadedSettings (from the fetchSettingsPromise) here
          const initialMasterVolume =
            loadedSettings?.masterVolume ?? masterVolumeUiRef.current ?? 1;
          masterGainNodeRef.current.gain.setValueAtTime(
            initialMasterVolume,
            audioContextRef.current!.currentTime
          );
          setMasterVolumeUI(initialMasterVolume); // Update UI state for master volume
          console.log('[Client] Applied initial master volume:', initialMasterVolume);
        }

        // Apply initial solo/mute states to the gain nodes *after* all tracks are set up and connected
        updateSoloStates(); // Re-run solo/mute calculation based on loaded states
        console.log('[Client] Initial solo/mute states applied.');

        // Initialize seek offset and current time after setting duration
        seekOffsetRef.current = 0;
        setCurrentTime(0);

        setIsAudioInitialized(true); // Mark audio initialization as complete if no critical errors
      }
    } catch (e) {
      // This catch block might only be hit if allSettled itself throws (very rare)
      console.error('[Client] An unexpected error occurred during waiting for promises:', e);
      setError('An unexpected error occurred during setup.');
      setIsAudioInitialized(false);
    } finally {
      console.log('[Client] initAudioAndSettings function finished.');
      setIsLoading(false); // Loading process is now complete (either successfully or with errors)
      if (!error && !loadError) console.log('[Client] Ready to play.');
    }
  }, [isAuthenticated, currentUserId, songData.id, songData.tracks, loadError, error, setTrackStateVersion, updateSoloStates]); // Keep dependencies updated with all state setters and refs

  // --- Handlers for Comments and Votes ---

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentContent.trim() || !isAuthenticated || !songData?.id) {
      console.warn(
        '[Client] Cannot post comment: Content empty, not authenticated, or missing song data.'
      );
      return;
    }

    console.log(
      `[Client] Posting comment for song version ${songData.id} with content: "${commentContent}"`
    );

    try {
      const response = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          songVersionId: songData.id,
          content: commentContent,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Client] API Error posting comment:', data);
        // Optionally display an error message to the user
      } else {
        console.log('[Client] Comment posted successfully:', data.comment);
        // Add the new comment to the state and clear the input field
        setComments((prevComments) => [...prevComments, data.comment]);
        setCommentContent('');
      }
    } catch (err) {
      console.error('[Client] Network error posting comment:', err);
      // Optionally display a network error message
    }
  };

  const handleVote = async (type: 'UPVOTE' | 'DOWNVOTE') => {
    if (!isAuthenticated || !songData?.id) {
      console.warn('[Client] Cannot vote: Not authenticated or missing song data.');
      return;
    }

    console.log(`[Client] Submitting vote "${type}" for song version ${songData.id}`);

    try {
      const response = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ songVersionId: songData.id, type }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Client] API Error submitting vote:', data);
        // Optionally display an error message
      } else {
        console.log('[Client] Vote submitted successfully:', data.vote);
        console.log('[Client] New vote counts:', data.totalUpvotes, data.totalDownvotes);
        // Update vote counts and user's vote state based on API response
        setTotalUpvotes(data.totalUpvotes);
        setTotalDownvotes(data.totalDownvotes);
        setUserVoteType(data.vote.type); // Set the type of the vote the user just cast
      }
    } catch (err) {
      console.error('[Client] Network error submitting vote:', err);
      // Optionally display a network error message
    }
  };

  // Function to handle removing user's vote (optional)

  const handlePlay = useCallback(async () => {
    // If audio is not yet initialized, trigger the initialization process first
    if (!isAudioInitialized && !isLoading) {
      console.log('[Client] Play clicked, but audio not initialized. Initializing now...');
      await initAudioAndSettings(); // Await initialization
      console.log("[Client] Initialization triggered. Click Play again if audio doesn't start.");
      return; // Exit the current handlePlay execution
    }

    // Now that audio is initialized, proceed with playback if not already playing and not loading
    if (!audioContextRef.current || isLoading || isPlaying) {
      console.warn(
        '[Client] Cannot play: AudioContext not ready (before explicit check), still loading, or already playing.'
      );
      // Add logs here to see the specific conditions
      console.log('Debug Play Check: audioContextRef.current =', audioContextRef.current);
      console.log('Debug Play Check: isLoading =', isLoading);
      console.log('Debug Play Check: isPlaying =', isPlaying);
      return; // Prevent playback if not ready
    }

    // --- Get AudioContext instance ---
    // Add an explicit check and logging right before accessing it
    const audioContext = audioContextRef.current;
    console.log('Debug Play: Attempting to get audioContext. Value:', audioContext);

    if (!audioContext) {
      console.error(
        '[Client] Error: AudioContext is null right after passing initial checks in handlePlay.'
      );
      setError('Audio system not fully ready for playback.');
      return; // Explicitly return if still null
    }
    // If we reach here, audioContext is confirmed to be a valid object

    // Ensure AudioContext is running (it might be suspended even after resume() if browser policy changed)
    if (audioContext.state === 'suspended') {
      console.log('[Client] AudioContext suspended on Play click, attempting resume...');
      try {
        await audioContext.resume();
        console.log('[Client] AudioContext resumed by Play button click.');
      } catch (e) {
        console.error('[Client] Error resuming AudioContext on Play click:', e);
        setError('Could not resume audio playback. Please try again.');
        return; // Cannot play if context won't resume
      }
    }

    console.log('[Client] Starting playback...');
    const currentTimeAtStart = audioContext.currentTime; // Use the validated audioContext

    console.log('[Client] Starting playback...');
    setIsPlaying(true);
    playingSources.clear();

    trackStatesRef.current.forEach((state) => {
      // Stop any existing sources for this track before creating a new one
      if (state.sourceNode) {
        try {
          state.sourceNode.stop();
        } catch (e) {
          console.warn('[Client] Error stopping previous source:', e);
        }
        state.sourceNode.disconnect();
      }

      try {
        const newSourceNode = audioContext.createBufferSource();
        newSourceNode.buffer = state.buffer;

        // Connect the new source node
        newSourceNode.connect(state.pannerNode);

        // *** MODIFIED SECTION START ***
        // Calculate the actual start time in the future
        // const startTime = currentTimeAtStart; // Start immediately
        const startTime = currentTimeAtStart + 0.05; // Start slightly in the future for precision

        // Calculate the duration remaining from the seek offset
        const durationRemaining = state.buffer.duration - seekOffsetRef.current;

        // Ensure we don't start if the seek offset is beyond the track duration
        if (durationRemaining <= 0) {
          console.log(
            `[Client] Track ${state.buffer.duration} skipped due to seek offset ${seekOffsetRef.current}`
          );
          return; // Skip this track if seek is past its end
        }

        // Start playback from the seek offset
        newSourceNode.start(startTime, seekOffsetRef.current, durationRemaining);
        // start(when, offset, duration)
        // when: context time when playback should start
        // offset: position in the buffer to start from
        // duration: how much of the buffer to play

        console.log(
          `[Client] Starting track (duration ${state.buffer.duration.toFixed(2)}) from offset ${seekOffsetRef.current.toFixed(2)}s at context time ${startTime.toFixed(2)}s`
        );
        // *** MODIFIED SECTION END ***

        playingSources.add(newSourceNode);

        newSourceNode.onended = () => {
          console.log(`[Client] Track ended. Removing from playing sources.`);
          playingSources.delete(newSourceNode);
          // Check if all sources from the *current playback session* have ended
          // This is slightly tricky if tracks have different lengths.
          // A simple check is if *any* source is still playing.
          if (playingSources.size === 0) {
            console.log('[Client] All playing sources ended.');
            setIsPlaying(false);
            setCurrentTime(duration); // Set current time to duration when all end
            seekOffsetRef.current = 0; // Reset seek offset for next play
            // Stop the time update interval when playback finishes naturally
            if (timeUpdateIntervalRef.current) {
              clearInterval(timeUpdateIntervalRef.current);
              timeUpdateIntervalRef.current = null;
            }
          }
        };

        state.sourceNode = newSourceNode;
      } catch (e) {
        console.error(`[Client] Error starting playback for a track:`, e);
        playingSources.delete(state.sourceNode as any);
      }
    });

    // *** ADDED SECTION START ***
    // Start the interval to update the current time display
    if (timeUpdateIntervalRef.current) {
      clearInterval(timeUpdateIntervalRef.current); // Clear any existing interval
    }
    timeUpdateIntervalRef.current = setInterval(() => {
      // *** MODIFIED CONDITION START ***
      // Change condition to only check if audio context is available
      if (audioContextRef.current) {
        // *** MODIFIED CONDITION END ***

        // Calculate current time based on playback start time and current context time
        // This calculation needs the *current* values of playbackStartTimeRef and seekOffsetRef
        // which are refs and do not cause staleness issues in closures.
        const elapsedContextTime =
          audioContextRef.current.currentTime - playbackStartTimeRef.current;
        let currentPos = seekOffsetRef.current + elapsedContextTime;

        // Cap the current position at the total duration
        if (currentPos > duration) {
          currentPos = duration;
        }

        console.log(
          '[Client] Time Update Interval: calculated currentPos =',
          currentPos.toFixed(2)
        );

        setCurrentTime(currentPos); // Update the state for display

        // Optional: Stop the interval if playback finishes based on time
        // Use the duration state, which is stable during playback
        if (currentPos >= duration) {
          // Check against duration state
          console.log('[Client] Playback reached end based on time.');
          // This call to handleStop needs to happen regardless of the 'isPlaying' value *inside the interval*.
          // If the interval runs and calculates a time >= duration, it should stop.
          // The handleStop function will handle setting isPlaying(false) and clearing the interval.
          handleStop(); // Call stop handler
        }
      } else {
        // This else block should ideally not be hit if the interval was started correctly after init
        console.warn('[Client] Time Update Interval: AudioContext is null.');
        // Optionally clear the interval here if AudioContext is null unexpectedly
        if (timeUpdateIntervalRef.current) {
          clearInterval(timeUpdateIntervalRef.current);
          timeUpdateIntervalRef.current = null;
        }
      }
    }, 100); // Update every 100ms

    // *** ADDED SECTION END ***

    console.log('[Client] All tracks start commands issued.');
  }, [isLoading, isPlaying, isAudioInitialized, initAudioAndSettings]);

  const handleStop = useCallback(() => {
    if (!audioContextRef.current || !isPlaying) {
      console.log('[Client] Cannot stop: Not currently playing or audio context not ready.');
      return;
    }

    console.log('[Client] Stopping playback...');

    // Calculate the current position when stopping
    const elapsedContextTime = audioContextRef.current.currentTime - playbackStartTimeRef.current;
    let currentPos = seekOffsetRef.current + elapsedContextTime;

    // Cap the current position at the total duration
    if (currentPos > duration) {
      currentPos = duration;
    }

    // Store the current position as the new seek offset for the next play
    seekOffsetRef.current = currentPos;
    setCurrentTime(currentPos); // Update the UI display to the stop position

    playingSources.forEach((source) => {
      try {
        if (source && typeof source.stop === 'function') {
          source.stop(0); // Stop immediately
        }
      } catch (e) {
        console.warn('[Client] Error stopping track source during stop action:', e);
      }
    });
    playingSources.clear();

    setIsPlaying(false);
    console.log('[Client] All tracks stop commands issued.');

    // *** ADDED SECTION START ***
    // Clear the time update interval when stopping
    if (timeUpdateIntervalRef.current) {
      clearInterval(timeUpdateIntervalRef.current);
      timeUpdateIntervalRef.current = null;
    }
    // *** ADDED SECTION END ***
  }, [isPlaying]);

  // --- Handler for Seeking ---
  const handleSeek = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!audioContextRef.current || duration === 0) {
        console.warn('[Client] Cannot seek: Audio context not ready or duration is zero.');
        return;
      }

      // Calculate the seek position based on the click/drag event
      const timeline = e.currentTarget; // The div element itself
      const rect = timeline.getBoundingClientRect();
      const clickX = e.clientX - rect.left; // X position relative to the element
      const percentage = clickX / rect.width; // Percentage across the element (0 to 1)

      const seekTime = duration * percentage; // Calculate the time in seconds

      console.log(
        `[Client] Seeking to ${seekTime.toFixed(2)}s (${(percentage * 100).toFixed(1)}%)`
      );

      // Update the seek offset reference
      seekOffsetRef.current = seekTime;
      setCurrentTime(seekTime); // Update the UI display immediately

      // If currently playing, stop and restart playback from the new seek position
      if (isPlaying) {
        console.log('[Client] Currently playing, stopping and restarting after seek.');
        // Stopping will record the current time, but we just set seekOffsetRef,
        // so the subsequent play will use the new offset.
        handleStop(); // Stop playback
        // Call handlePlay shortly after to allow nodes to clean up.
        // A small delay might be needed, or rely on the user clicking play again.
        // For simplicity, let's call play immediately, handlePlay logic will manage start.
        handlePlay(); // Start playback from the new offset
      } else {
        console.log('[Client] Not playing, updated seek position only.');
        // If not playing, just update the displayed time and seek offset.
        // Playback will start from this position on the next play click.
      }
    },
    [audioContextRef, duration, isPlaying, handleStop, handlePlay]
  ); // Dependencies

  const handleVolumeChange = useCallback((trackId: string, volume: number) => {
    const trackState = trackStatesRef.current.get(trackId);
    if (trackState && audioContextRef.current) {
      console.log(`[Client] Setting volume for ${trackId} to ${volume.toFixed(2)}`);
      trackState.gainNode.gain.setValueAtTime(volume, audioContextRef.current.currentTime);
      trackState.volume = volume;
      if (trackState.isMuted) {
        console.warn(`[Client] Track ${trackId} volume changed while muted.`);
      }
    }
  }, []);

  const handlePanChange = useCallback((trackId: string, pan: number) => {
    const trackState = trackStatesRef.current.get(trackId);
    if (trackState && audioContextRef.current) {
      console.log(`[Client] Setting pan for ${trackId} to ${pan.toFixed(2)}`);
      trackState.pannerNode.pan.setValueAtTime(pan, audioContextRef.current.currentTime);
      trackState.pan = pan;
    }
  }, []);

  const handleMuteToggle = useCallback(
    (trackId: string, isMuted: boolean) => {
      const trackState = trackStatesRef.current.get(trackId);
      if (trackState && audioContextRef.current) {
        console.log(`[Client] ${isMuted ? 'Muting' : 'Unmuting'} track ${trackId}`);
        const targetVolume = isMuted ? 0 : trackState.volume;
        trackState.gainNode.gain.cancelScheduledValues(audioContextRef.current.currentTime);
        trackState.gainNode.gain.setValueAtTime(
          trackState.gainNode.gain.value,
          audioContextRef.current.currentTime
        );
        trackState.gainNode.gain.linearRampToValueAtTime(
          targetVolume,
          audioContextRef.current.currentTime + 0.01
        );

        trackState.isMuted = isMuted;

        if (isMuted && trackState.isSoloed) {
          trackState.isSoloed = false;
        }

        updateSoloStates();

        setTrackStateVersion((prev) => prev + 1); // Trigger a re-render
      }
    },
    [updateSoloStates]
  );

  const handleSoloToggle = useCallback(
    (trackId: string, isSoloed: boolean) => {
      console.log(`[Client] ${isSoloed ? 'Soloing' : 'Un-soloing'} track ${trackId}`);
      const soloedTrackState = trackStatesRef.current.get(trackId);
      if (!soloedTrackState || !audioContextRef.current) return;

      soloedTrackState.isSoloed = isSoloed;

      updateSoloStates();

      setTrackStateVersion((prev) => prev + 1); // Trigger a re-render
    },
    [updateSoloStates]
  );

  const handleMasterVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    // Update the audio node (correct)
    if (masterGainNodeRef.current && audioContextRef.current) {
      masterGainNodeRef.current.gain.setValueAtTime(newVolume, audioContextRef.current.currentTime);
      // masterVolumeUiRef.current = newVolume; // <-- This line is no longer needed here
      console.log(`[Client] Master volume set to ${newVolume.toFixed(2)}`);
    }
    // Update the state for the UI (this triggers a re-render)
    setMasterVolumeUI(newVolume);
  }, []);

  const handleSaveSettings = async () => {
    if (
      !isAudioInitialized ||
      isSaving ||
      isLoading ||
      !isAuthenticated ||
      !currentUserId ||
      !songData?.id
    ) {
      console.warn(
        '[Client] Cannot save: Audio not initialized, or already saving/loading/not authenticated.'
      );
      return;
    }

    setIsSaving(true);
    setSaveStatus(null);

    console.log(
      `[Client] Attempting to save settings for user ${currentUserId} on song version ${songData.id}...`
    );

    const trackSettings: { [trackId: string]: TrackSettings } = {};
    trackStatesRef.current.forEach((state, trackId) => {
      trackSettings[trackId] = {
        volume: state.volume,
        pan: state.pan,
        isMuted: state.isMuted,
        isSoloed: state.isSoloed,
      };
    });

    const masterVolume = masterGainNodeRef.current?.gain.value ?? masterVolumeUiRef.current ?? 1;

    const settingsToSave = {
      songVersionId: songData.id,
      trackSettings: trackSettings,
      masterVolume: masterVolume,
    };

    try {
      const response = await fetch('/api/save-mix-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settingsToSave),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('[Client] API Error saving settings:', errorData);
        setSaveStatus(`Save failed: ${errorData.message || response.statusText}`);
      } else {
        const successData = await response.json();
        console.log(
          '[Client] Settings saved successfully (API confirmed):',
          successData.message,
          'ID:',
          successData.savedSettingId
        );
        setSaveStatus('Settings saved!');
      }
    } catch (error) {
      console.error('[Client] Network or unexpected error saving settings:', error);
      setSaveStatus(`Save failed: Network error or unexpected issue.`);
    } finally {
      setIsSaving(false);
      setTimeout(() => setSaveStatus(null), 5000);
    }
  };

  if (status === 'loading') {
    return <div className="container mx-auto p-4 text-white">Loading authentication status...</div>;
  }

  if (!isAuthenticated) {
    return (
      <div className="container mx-auto p-4 text-white">
        <p className="text-xl mb-4">Please sign in to access the mixing board.</p>
        <a href="/auth/signin?callbackUrl=' + window.location.pathname">Sign In</a>
      </div>
    );
  }

  if (!songData || isLoading) {
    const loadingMessage = isLoading
      ? 'Loading audio tracks and settings...'
      : 'Waiting for audio system to initialize (Click Play to start loading)';

    return <div className="container mx-auto p-4 text-white">{loadingMessage}</div>;
  }

  if (error || loadError) {
    return (
      <div className="container mx-auto p-4 text-red-500">
        <h2 className="text-xl font-bold mb-2">Error Loading Mix</h2>
        {error && <p>Audio Error: {error}</p>}
        {loadError && <p>Settings Error: {loadError}</p>}
        <p className="mt-4">Please try again or check the console for details.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-gray-900 text-white">
      <div className="w-full lg:w-1/4 p-4 bg-gray-800 flex flex-col">
        <h2 className="text-xl font-bold mb-4">
          Mix: {songData.songName} - {songData.name}
        </h2>
        <p className="text-sm text-gray-400 mb-4">
          Logged in as: {session?.user?.email} ({session?.user?.role as string})
        </p>
        <h3 className="text-lg font-semibold mb-4">Master Controls</h3>
        <div className="flex space-x-2 mb-4">
          <button
            className={`px-4 py-2 font-bold rounded ${isPlaying ? 'bg-gray-500 cursor-not-allowed' : 'bg-green-500 hover:bg-green-700'} text-white`}
            onClick={handlePlay}
            disabled={isPlaying || isLoading}
          >
            {isLoading ? 'Loading...' : isPlaying ? 'Playing' : 'Play'}
          </button>
          <button
            className={`px-4 py-2 font-bold rounded ${!isPlaying ? 'bg-gray-500 cursor-not-allowed' : 'bg-red-500 hover:bg-red-700'} text-white`}
            onClick={handleStop}
            disabled={!isPlaying}
          >
            Stop
          </button>
        </div>
        {/* --- Playback Timeline / Progress Bar --- */}
        {/* Only show if audio is initialized and duration is known */}
        {isAudioInitialized && duration > 0 && (
          <div className="mb-4">
            {/* Display current time and total duration */}
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>{formatTime(currentTime)}</span> {/* Format current time */}
              <span>{formatTime(duration)}</span> {/* Format total duration */}
            </div>
            {/* The clickable timeline area */}
            <div
              className="w-full bg-gray-600 rounded h-2 cursor-pointer relative"
              onClick={handleSeek} // Handle click for seeking
              // Optional: Add a tooltip showing the time on hover
            >
              {/* The filled progress bar */}
              <div
                className="bg-blue-500 h-2 rounded"
                style={{ width: `${(currentTime / duration) * 100}%` }} // Control width based on progress
              ></div>
              {/* Optional: Add a draggable playhead circle */}
            </div>
          </div>
        )}
        {/* --- End Playback Timeline --- */}
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-300">Master Vol</label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={masterVolumeUI} // <-- Bind to the state variable
            onChange={handleMasterVolumeChange}
            disabled={isLoading || !isAudioInitialized}
            className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-50"
          />
        </div>
        <button
          className={`px-4 py-2 font-bold rounded ${isSaving ? 'bg-gray-500 cursor-not-allowed' : 'bg-blue-500 hover:bg-blue-700'} text-white mb-4`}
          onClick={handleSaveSettings}
          disabled={isLoading || isSaving || !isAuthenticated || !isAudioInitialized}
        >
          {isSaving ? 'Saving...' : 'Save Settings'}
        </button>
        {saveStatus && (
          <p
            className={`text-sm mb-4 ${saveStatus.includes('failed') ? 'text-red-400' : 'text-green-400'}`}
          >
            {saveStatus}
          </p>
        )}
        {/* --- Collaboration Section (Comments & Votes) --- */}
        <div className="mt-auto pt-4 border-t border-gray-700">
          {' '}
          {/* mt-auto pushes it to bottom */}
          <h3 className="text-lg font-semibold mb-4">Collaboration</h3>
          {/* Voting Section */}
          <div className="mb-6">
            <h4 className="text-md font-semibold mb-2">Votes</h4>
            <div className="flex items-center space-x-4">
              {/* Upvote Button */}
              <button
                className={`px-4 py-2 rounded font-bold text-sm ${userVoteType === 'UPVOTE' ? 'bg-blue-600' : 'bg-gray-600 hover:bg-gray-500'} text-white disabled:opacity-50`}
                onClick={() => handleVote('UPVOTE')}
                disabled={!isAuthenticated} // Disable if not authenticated
              >
                👍 {totalUpvotes}
              </button>
              {/* Downvote Button */}
              <button
                className={`px-4 py-2 rounded font-bold text-sm ${userVoteType === 'DOWNVOTE' ? 'bg-red-600' : 'bg-gray-600 hover:bg-gray-500'} text-white disabled:opacity-50`}
                onClick={() => handleVote('DOWNVOTE')}
                disabled={!isAuthenticated} // Disable if not authenticated
              >
                👎 {totalDownvotes}
              </button>
              {/* Optional: Remove Vote Button */}
              {/* {userVoteType && (
                  <button
                       className="px-4 py-2 rounded font-bold text-sm bg-yellow-600 hover:bg-yellow-700 text-white disabled:opacity-50"
                       onClick={handleRemoveVote}
                       disabled={!isAuthenticated}
                  >
                      Clear Vote
                  </button>
              )} */}
            </div>
            {!isAuthenticated && <p className="text-xs text-gray-400 mt-2">Sign in to vote.</p>}
          </div>
          {/* Comments Section */}
          <div>
            <h4 className="text-md font-semibold mb-2">Comments ({comments.length})</h4>
            {/* New Comment Form */}
            <form onSubmit={handlePostComment} className="mb-4 space-y-2">
              <textarea
                className="w-full p-2 rounded text-gray-900 text-sm disabled:opacity-50"
                rows={3}
                placeholder={isAuthenticated ? 'Add a comment...' : 'Sign in to comment...'}
                value={commentContent}
                onChange={(e) => setCommentContent(e.target.value)}
                disabled={!isAuthenticated} // Disable if not authenticated
              ></textarea>
              <button
                type="submit"
                className="w-full justify-center py-1 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!isAuthenticated || !commentContent.trim()} // Disable if not authenticated or empty
              >
                Post Comment
              </button>
              {!isAuthenticated && (
                <p className="text-xs text-gray-400 mt-2">Sign in to comment.</p>
              )}
            </form>

            {/* List Existing Comments */}
            {comments.length === 0 ? (
              <p className="text-gray-400 text-sm">No comments yet. Be the first!</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {comments.map((comment) => (
                  <li key={comment.id} className="bg-gray-700 p-3 rounded">
                    <p className="text-gray-300 break-words">{comment.content}</p>
                    <p className="text-gray-500 text-xs mt-1">
                      — {comment.user?.name || comment.user?.email || 'Anonymous'} on{' '}
                      {new Date(comment.createdAt).toLocaleDateString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>{' '}
          {/* End Comments Section */}
        </div>{' '}
        {/* End Collaboration Section Div */}
      </div>
      {/* Left Panel (Master Controls, Collaboration) */}
      <div className="w-full lg:w-1/4 p-4 bg-gray-800 flex flex-col">
        {/* ... (Master Controls, Play/Stop, Volume, Save Settings) ... */}

        {saveStatus && (
          <p
            className={`text-sm mb-4 ${saveStatus.includes('failed') ? 'text-red-400' : 'text-green-400'}`}
          >
            {saveStatus}
          </p>
        )}
      </div>{' '}
      {/* End Left Panel Div */}
      <div className="w-full lg:w-3/4 p-4 overflow-x-auto">
        <div className="flex space-x-4 pb-4 min-w-max">
          {songData.tracks.map((track) => {
            const trackState = trackStatesRef.current.get(track.id);

            const initialVolume = trackState?.volume ?? 1;
            const initialPan = trackState?.pan ?? 0;
            const initialMuted = trackState?.isMuted ?? false;
            const initialSoloed = trackState?.isSoloed ?? false;

            return (
              <TrackStrip
                key={track.id}
                track={track}
                onVolumeChange={handleVolumeChange}
                onPanChange={handlePanChange}
                onMuteToggle={handleMuteToggle}
                onSoloToggle={handleSoloToggle}
                initialVolume={initialVolume}
                initialPan={initialPan}
                initialMuted={initialMuted}
                initialSoloed={initialSoloed}
                disabled={isLoading || !isAudioInitialized}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
