import { AudioPlayer } from './AudioPlayer';

export class LiveWaveform {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audioPlayer: AudioPlayer;
  private animationFrameId: number | null = null;
  private isRunning: boolean = false;

  // Display settings - ~10k samples = ~227ms at 44.1kHz, fast enough to see transients
  private sampleWindow: number = 10000;
  private waveformColor: string = '#00ff88';
  private lineWidth: number = 1.5;

  constructor(canvas: HTMLCanvasElement, audioPlayer: AudioPlayer) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.audioPlayer = audioPlayer;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    if (rect) {
      this.canvas.width = rect.width;
      // Height is set by CSS (100px)
      this.canvas.height = 100;
    }
  }

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.render();
  }

  stop(): void {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private render = (): void => {
    if (!this.isRunning) return;

    this.draw();
    this.animationFrameId = requestAnimationFrame(this.render);
  };

  private draw(): void {
    const { width, height } = this.canvas;
    const centerY = height / 2;

    // Clear canvas (transparent so main visualizer shows through)
    this.ctx.clearRect(0, 0, width, height);

    // Get waveform data from audio player
    const waveformData = this.audioPlayer.getWaveformData();

    if (!waveformData || !this.audioPlayer.getIsPlaying()) {
      // Draw faint center line when not playing
      this.ctx.strokeStyle = 'rgba(0, 255, 136, 0.15)';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(0, centerY);
      this.ctx.lineTo(width, centerY);
      this.ctx.stroke();
      return;
    }

    // Display past samples with current sample at the right edge
    const samplesToDisplay = Math.min(this.sampleWindow, waveformData.length);
    const samplesPerPixel = samplesToDisplay / width;
    const startIdx = waveformData.length - samplesToDisplay;

    // Draw subtle glow first (behind main line)
    this.ctx.strokeStyle = 'rgba(0, 255, 136, 0.2)';
    this.ctx.lineWidth = 5;
    this.ctx.beginPath();

    for (let x = 0; x < width; x++) {
      const sampleIdx = Math.floor(startIdx + x * samplesPerPixel);
      const sample = waveformData[sampleIdx] || 0;
      const y = centerY - sample * (height * 0.4);

      if (x === 0) {
        this.ctx.moveTo(x, y);
      } else {
        this.ctx.lineTo(x, y);
      }
    }
    this.ctx.stroke();

    // Draw the main waveform line
    this.ctx.strokeStyle = this.waveformColor;
    this.ctx.lineWidth = this.lineWidth;
    this.ctx.beginPath();

    for (let x = 0; x < width; x++) {
      const sampleIdx = Math.floor(startIdx + x * samplesPerPixel);
      const sample = waveformData[sampleIdx] || 0;
      const y = centerY - sample * (height * 0.4);

      if (x === 0) {
        this.ctx.moveTo(x, y);
      } else {
        this.ctx.lineTo(x, y);
      }
    }
    this.ctx.stroke();
  }

  setSampleWindow(samples: number): void {
    this.sampleWindow = Math.max(512, Math.min(16384, samples));
  }

  setColor(color: string): void {
    this.waveformColor = color;
  }
}
