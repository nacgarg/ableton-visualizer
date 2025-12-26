export class PlaybackController {
  private isPlaying: boolean = false;
  private tempo: number = 120;
  private duration: number = 0;
  private startTime: number = 0;
  private pausedAt: number = 0;
  private lastFrameTime: number = 0;

  setTempo(tempo: number): void {
    this.tempo = tempo;
  }

  setDuration(duration: number): void {
    this.duration = duration;
  }

  play(): void {
    if (this.isPlaying) return;

    this.isPlaying = true;
    this.startTime = performance.now() - this.beatToMs(this.pausedAt);
    this.lastFrameTime = performance.now();
  }

  pause(): void {
    if (!this.isPlaying) return;

    this.isPlaying = false;
    this.pausedAt = this.getCurrentBeat();
  }

  stop(): void {
    this.isPlaying = false;
    this.pausedAt = 0;
  }

  seek(beat: number): void {
    const wasPlaying = this.isPlaying;

    if (wasPlaying) {
      this.pause();
    }

    this.pausedAt = Math.max(0, Math.min(beat, this.duration));

    if (wasPlaying) {
      this.play();
    }
  }

  seekToPercentage(percentage: number): void {
    const beat = (percentage / 100) * this.duration;
    this.seek(beat);
  }

  getCurrentBeat(): number {
    if (!this.isPlaying) {
      return this.pausedAt;
    }

    const now = performance.now();
    const elapsedMs = now - this.startTime;
    let beat = this.msToBeat(elapsedMs);

    // Loop back to start if we've reached the end
    if (beat >= this.duration) {
      beat = 0;
      this.startTime = now;
    }

    return beat;
  }

  getDeltaTime(): number {
    const now = performance.now();
    const delta = now - this.lastFrameTime;
    this.lastFrameTime = now;
    return delta;
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  getTempo(): number {
    return this.tempo;
  }

  getDuration(): number {
    return this.duration;
  }

  getProgress(): number {
    return this.duration > 0 ? (this.getCurrentBeat() / this.duration) * 100 : 0;
  }

  private beatToMs(beat: number): number {
    return (beat / this.tempo) * 60000;
  }

  private msToBeat(ms: number): number {
    return (ms / 60000) * this.tempo;
  }

  // Format current time as bar.beat.subdivision
  formatTime(beat?: number): string {
    const b = beat ?? this.getCurrentBeat();
    const bar = Math.floor(b / 4) + 1;
    const beatInBar = Math.floor(b % 4) + 1;
    const subdivision = Math.floor((b % 1) * 4) + 1;
    return `${bar}.${beatInBar}.${subdivision}`;
  }
}
