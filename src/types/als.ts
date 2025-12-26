// Parsed Ableton Live Set project
export interface ALSProject {
  version: {
    major: number;
    minor: string;
    creator: string;
  };
  tempo: number;
  timeSignature: TimeSignature;
  tracks: Track[];
  duration: number; // Total duration in beats
}

export interface TimeSignature {
  numerator: number;
  denominator: number;
}

// Base track type
export type Track = MidiTrack | AudioTrack | GroupTrack | ReturnTrack;

export interface BaseTrack {
  id: number;
  name: string;
  color: number; // Ableton color index (0-69, -1 for default)
  isMuted: boolean;
  groupId: number;
}

export interface MidiTrack extends BaseTrack {
  type: 'midi';
  clips: MidiClip[];
}

export interface AudioTrack extends BaseTrack {
  type: 'audio';
  clips: AudioClip[];
}

export interface GroupTrack extends BaseTrack {
  type: 'group';
}

export interface ReturnTrack extends BaseTrack {
  type: 'return';
}

// MIDI Clip
export interface MidiClip {
  id: number;
  name: string;
  startTime: number; // Absolute position in beats
  endTime: number;
  duration: number;
  isDisabled: boolean;
  isLooped: boolean;
  loopStart: number;
  loopEnd: number;
  notes: MidiNote[];
  color: number;
}

// Individual MIDI note
export interface MidiNote {
  id: number;
  pitch: number; // MIDI note number (0-127)
  startTime: number; // Absolute time in beats
  duration: number;
  velocity: number; // 0-127
}

// Audio Clip
export interface AudioClip {
  id: number;
  name: string;
  startTime: number;
  endTime: number;
  duration: number;
  isDisabled: boolean;
  samplePath: string;
  sampleRate: number;
  sampleDuration: number; // In samples
  color: number;
  // Loop/warp settings for waveform display
  loopStart: number; // Where in the sample to start (in beats)
  loopEnd: number; // Where in the sample to end (in beats)
  hiddenLoopStart: number; // Sample start in beat grid
  hiddenLoopEnd: number; // Sample end in beat grid (full sample length)
  isWarped: boolean;
  isLooped: boolean; // Whether the clip loops
  startRelative: number; // Offset into the loop where playback begins (0 = from loopStart)
}

// Visual note for rendering
export interface VisualNote {
  note: MidiNote;
  trackIndex: number;
  trackColor: number;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number; // Parallax depth layer
  isPlaying: boolean;
  hasPlayed: boolean;
  animationProgress: number;
}

// Visual audio clip for rendering
export interface VisualAudioClip {
  clip: AudioClip;
  trackIndex: number;
  trackColor: number;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
  waveformPeaks: { min: number; max: number }[] | null;
  waveformDuration: number; // Duration of the full waveform in seconds
}
