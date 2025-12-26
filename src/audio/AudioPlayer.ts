import { PlaybackController } from '../playback/PlaybackController';

export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private audioBuffer: AudioBuffer | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private playback: PlaybackController;

  // Offset in measures (bars) - where the audio starts relative to project
  // Supports fractional values: 10.5 = 10 bars + 2 beats (since 0.5 bar = 2 beats)
  private measureOffset: number = 0;
  private isPlaying: boolean = false;
  private audioStartTime: number = 0; // AudioContext time when playback started
  private audioPausedAt: number = 0; // Position in audio (seconds) when paused
  private delayedStartTimeout: number | null = null;

  private fileName: string = '';

  // For live waveform visualization
  private waveformData: Float32Array<ArrayBuffer> | null = null;

  constructor(playback: PlaybackController) {
    this.playback = playback;
  }

  async loadFile(file: File): Promise<boolean> {
    try {
      if (!this.audioContext) {
        this.audioContext = new AudioContext();
      }

      // Resume context if suspended (required for user gesture)
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      const arrayBuffer = await file.arrayBuffer();
      this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      this.fileName = file.name;

      // Create analyser node for waveform visualization
      if (!this.analyserNode) {
        this.analyserNode = this.audioContext.createAnalyser();
        // Use max FFT size for detailed waveform (16384 = ~372ms at 44.1kHz)
        this.analyserNode.fftSize = 16384;
        this.analyserNode.smoothingTimeConstant = 0;
        this.waveformData = new Float32Array(this.analyserNode.fftSize) as Float32Array<ArrayBuffer>;
      }

      // Create gain node for volume control
      if (!this.gainNode) {
        this.gainNode = this.audioContext.createGain();
        // Connect: source -> analyser -> gain -> destination
        this.analyserNode.connect(this.gainNode);
        this.gainNode.connect(this.audioContext.destination);
      }

      console.log(`Audio loaded: ${file.name}, duration: ${this.audioBuffer.duration.toFixed(2)}s`);
      return true;
    } catch (err) {
      console.error('Failed to load audio file:', err);
      return false;
    }
  }

  setMeasureOffset(measures: number): void {
    this.measureOffset = measures;
    const beats = measures * 4;
    console.log(`Audio offset set to ${measures} bars (${beats} beats)`);
  }

  /**
   * Get the offset in beats (supports fractional bars)
   * e.g., 10.5 bars = 42 beats
   */
  getOffsetBeats(): number {
    return this.measureOffset * 4;
  }

  getMeasureOffset(): number {
    return this.measureOffset;
  }

  getFileName(): string {
    return this.fileName;
  }

  hasAudio(): boolean {
    return this.audioBuffer !== null;
  }

  getDuration(): number {
    return this.audioBuffer?.duration ?? 0;
  }

  /**
   * Convert project beat position to audio time (seconds)
   * Takes into account the measure offset
   */
  private beatToAudioTime(beat: number): number {
    const tempo = this.playback.getTempo();
    const offsetBeats = this.measureOffset * 4; // 4 beats per measure
    const audioBeats = beat - offsetBeats;
    const audioSeconds = (audioBeats / tempo) * 60;
    return audioSeconds;
  }

  play(): void {
    if (!this.audioBuffer || !this.audioContext) return;

    // Cancel any pending delayed start
    this.cancelDelayedStart();

    // If already playing, don't restart
    if (this.isPlaying && this.sourceNode) return;

    // Resume context if suspended
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    // Get current beat from playback controller
    const currentBeat = this.playback.getCurrentBeat();
    const audioTime = this.beatToAudioTime(currentBeat);

    // Don't play if we're before the audio starts
    if (audioTime < 0) {
      this.audioPausedAt = 0;
      // Audio will start when we reach the offset position
      this.isPlaying = true;
      this.scheduleDelayedStart(currentBeat);
      return;
    }

    // Don't play if we're past the end of the audio
    if (audioTime >= this.audioBuffer.duration) {
      this.isPlaying = false;
      return;
    }

    this.startPlayback(audioTime);
  }

  private cancelDelayedStart(): void {
    if (this.delayedStartTimeout !== null) {
      clearTimeout(this.delayedStartTimeout);
      this.delayedStartTimeout = null;
    }
  }

  private scheduleDelayedStart(currentBeat: number): void {
    // Calculate how long until audio should start
    const offsetBeats = this.getOffsetBeats();
    const beatsUntilStart = offsetBeats - currentBeat;
    const tempo = this.playback.getTempo();
    const msUntilStart = (beatsUntilStart / tempo) * 60000;

    if (msUntilStart > 0) {
      this.delayedStartTimeout = window.setTimeout(() => {
        this.delayedStartTimeout = null;
        // Check if we're still supposed to be playing
        if (this.isPlaying && this.playback.getIsPlaying()) {
          this.startPlayback(0);
        }
      }, msUntilStart);
    }
  }

  private startPlayback(fromSeconds: number): void {
    if (!this.audioBuffer || !this.audioContext || !this.gainNode) return;

    // Stop any existing playback
    this.stopSourceNode();

    // Create new source node
    this.sourceNode = this.audioContext.createBufferSource();
    this.sourceNode.buffer = this.audioBuffer;
    // Connect to analyser (which connects to gain -> destination)
    this.sourceNode.connect(this.analyserNode!);

    // Handle end of audio
    this.sourceNode.onended = () => {
      if (this.isPlaying) {
        this.isPlaying = false;
      }
    };

    // Start playback from the specified position
    this.audioStartTime = this.audioContext.currentTime - fromSeconds;
    this.sourceNode.start(0, fromSeconds);
    this.isPlaying = true;
  }

  pause(): void {
    // Cancel any pending delayed start
    this.cancelDelayedStart();

    if (!this.audioContext) return;

    // Save current position if we were actually playing audio
    if (this.sourceNode) {
      this.audioPausedAt = this.getCurrentAudioTime();
    }

    this.stopSourceNode();
    this.isPlaying = false;
  }

  stop(): void {
    this.cancelDelayedStart();
    this.stopSourceNode();
    this.isPlaying = false;
    this.audioPausedAt = 0;
  }

  private stopSourceNode(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      } catch {
        // Ignore errors if already stopped
      }
      this.sourceNode = null;
    }
  }

  /**
   * Seek to a specific beat position in the project
   */
  seek(beat: number): void {
    if (!this.audioBuffer) return;

    const wasPlaying = this.isPlaying;

    // Stop current playback
    this.cancelDelayedStart();
    this.stopSourceNode();
    this.isPlaying = false;

    // Calculate new audio position
    const audioTime = this.beatToAudioTime(beat);

    // Clamp to valid range
    if (audioTime < 0) {
      this.audioPausedAt = 0;
    } else if (audioTime >= this.audioBuffer.duration) {
      this.audioPausedAt = this.audioBuffer.duration;
    } else {
      this.audioPausedAt = audioTime;
    }

    // Resume if we were playing
    if (wasPlaying) {
      this.play();
    }
  }

  /**
   * Get current playback position in audio (seconds)
   */
  private getCurrentAudioTime(): number {
    if (!this.audioContext || !this.isPlaying) {
      return this.audioPausedAt;
    }
    return this.audioContext.currentTime - this.audioStartTime;
  }

  /**
   * Sync audio playback with the PlaybackController
   * Call this when playback state changes
   */
  syncWithPlayback(): void {
    const playbackIsPlaying = this.playback.getIsPlaying();

    if (playbackIsPlaying && !this.isPlaying) {
      this.play();
    } else if (!playbackIsPlaying && this.isPlaying) {
      this.pause();
    }
  }

  setVolume(volume: number): void {
    if (this.gainNode) {
      this.gainNode.gain.value = Math.max(0, Math.min(1, volume));
    }
  }

  getVolume(): number {
    return this.gainNode?.gain.value ?? 1;
  }

  /**
   * Get the current time-domain waveform data for visualization
   * Returns a Float32Array with values between -1 and 1
   */
  getWaveformData(): Float32Array<ArrayBuffer> | null {
    if (!this.analyserNode || !this.waveformData) return null;

    this.analyserNode.getFloatTimeDomainData(this.waveformData);
    return this.waveformData as Float32Array<ArrayBuffer>;
  }

  /**
   * Get the sample rate of the audio context
   */
  getSampleRate(): number {
    return this.audioContext?.sampleRate ?? 44100;
  }

  /**
   * Check if audio is currently playing
   */
  getIsPlaying(): boolean {
    return this.isPlaying;
  }
}
