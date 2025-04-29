// Define your TypeScript types here

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Band {
  id: string;
  name: string;
  description?: string;
  members?: User[];
  albums?: Album[];
}

export interface Album {
  id: string;
  name: string;
  bandId: string;
  songs?: Song[];
}

export interface Song {
  id: string;
  name: string;
  albumId: string;
  versions?: SongVersion[];
}

export interface SongVersion {
  id: string;
  name: string;
  songId: string;
  description?: string;
  tracks?: Track[];
}

export interface Track {
  id: string;
  name: string;
  fileUrl: string;
  icon?: string;
  songVersionId: string;
}

export interface TrackSettings {
  volume: number;
  pan: number;
  isMuted: boolean;
  isSoloed: boolean;
}

export interface SavedSettings {
  id?: string;
  userId: string;
  songVersionId: string;
  trackSettings: {
    [trackId: string]: TrackSettings;
  };
  masterVolume: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Comment {
  id: string;
  songVersionId: string;
  userId: string;
  content: string;
  createdAt: Date;
  user?: User;
}

export interface Vote {
  id: string;
  songVersionId: string;
  userId: string;
  type: 'UPVOTE' | 'DOWNVOTE';
  createdAt: Date;
  user?: User;
}

export interface SongData extends Omit<SongVersion, 'tracks'> {
  tracks: Track[];
  songName: string;
  albumId: string;
  bandId: string;
  userSettings?: SavedSettings; // Optional: could include initial settings if fetched server-side
  userMasterVolume?: number;
}

import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      role: string;
    } & Session['user'];
  }

  interface User {
    id: string;
    role: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    role: string;
  }
}

// Type for individual track settings saved by a user
export interface TrackSettings {
  volume: number;
  pan: number;
  isMuted: boolean;
  isSoloed: boolean;
}

// Type for the overall settings saved for a song version by a user
export interface SavedSettings {
  id?: string; // Optional if used before saving
  userId: string;
  songVersionId: string;
  masterVolume: number;
  trackSettings: { [trackId: string]: TrackSettings }; // Map trackId to its settings
}
