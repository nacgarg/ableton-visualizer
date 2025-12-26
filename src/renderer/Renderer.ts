import type { ALSProject, MidiTrack, AudioTrack, VisualNote, VisualAudioClip } from '../types/als';
import { PlaybackController } from '../playback/PlaybackController';
import { getAbletonColor, colorToCSS, lightenColor } from '../utils/colors';
import { easeOutCubic, lerp, clamp } from '../utils/easing';

interface RendererConfig {
  beatsVisible: number;
  noteHeight: number;
  noteAnimationDuration: number;
  parallaxLayers: number;
}

// Swing presets - amount is how far to push off-beat 16ths (0 = straight, 0.333 = triplet/66%)
const SWING_PRESETS = {
  none: 0,
  light: 0.04,      // ~54% swing
  medium: 0.0833,   // ~66% swing (triplet feel) - most common
  heavy: 0.125,     // ~75% swing
} as const;

// Visual effect settings
interface VisualEffects {
  chromaticAberration: boolean;
  aberrationIntensity: number;
  noteGlow: boolean;
  glowIntensity: number;
  parallaxEnabled: boolean;
  playedNoteOpacity: number;
  motionBlur: boolean;
  motionBlurAmount: number;
  rainbowMode: boolean;
  rainbowSpeed: number;
  pulseWithBeat: boolean;
  pulseIntensity: number;
  noteTrails: boolean;
  trailLength: number;
  scanline: boolean;
  scanlineIntensity: number;
  vignette: boolean;
  vignetteIntensity: number;
  bloomEffect: boolean;
  bloomIntensity: number;
}

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private playback: PlaybackController;
  private project: ALSProject | null = null;
  private animationFrameId: number | null = null;

  private visualNotes: VisualNote[] = [];
  private visualAudioClips: VisualAudioClip[] = [];
  private showPlayhead: boolean = true;

  // Swing amount: shifts off-beat 16th notes (0 = no swing, 0.0833 = 66% swing)
  private swingAmount: number = 0;

  // Visual effects settings
  private effects: VisualEffects = {
    chromaticAberration: true,
    aberrationIntensity: 8,
    noteGlow: true,
    glowIntensity: 20,
    parallaxEnabled: true,
    playedNoteOpacity: 0.4,
    motionBlur: false,
    motionBlurAmount: 0.3,
    rainbowMode: false,
    rainbowSpeed: 1,
    pulseWithBeat: false,
    pulseIntensity: 0.1,
    noteTrails: false,
    trailLength: 5,
    scanline: false,
    scanlineIntensity: 0.3,
    vignette: false,
    vignetteIntensity: 0.5,
    bloomEffect: false,
    bloomIntensity: 0.5,
  };

  // For trail effect - store previous positions
  private trailHistory: Map<number, Array<{x: number, y: number, opacity: number}>> = new Map();

  private config: RendererConfig = {
    beatsVisible: 32, // 16 beats before and after playhead
    noteHeight: 16,
    noteAnimationDuration: 400, // ms - slower animation
    parallaxLayers: 3,
  };

  // Parallax configuration per layer
  private parallaxConfig = [
    { speed: 1.3, scale: 1.2, opacity: 1.0 },   // Layer 0: Near
    { speed: 1.0, scale: 1.0, opacity: 0.7 },   // Layer 1: Middle
    { speed: 0.7, scale: 0.7, opacity: 0.4 },   // Layer 2: Far
  ];

  constructor(canvas: HTMLCanvasElement, playback: PlaybackController) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.playback = playback;

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
  }

  private handleResize(): void {
    const container = this.canvas.parentElement;
    if (container) {
      this.canvas.width = container.clientWidth;
      this.canvas.height = container.clientHeight;
    }
  }

  loadProject(project: ALSProject): void {
    this.project = project;
    this.prepareVisualElements();
  }

  private prepareVisualElements(): void {
    if (!this.project) return;

    this.visualNotes = [];
    this.visualAudioClips = [];

    // Get renderable tracks for Y positioning
    const renderableTracks = this.project.tracks.filter(
      (t): t is MidiTrack | AudioTrack => t.type === 'midi' || t.type === 'audio'
    );

    let trackIndex = 0;
    for (const track of renderableTracks) {
      // Assign layer based on track index for parallax effect
      const layer = trackIndex % this.config.parallaxLayers;

      if (track.type === 'midi') {
        for (const clip of track.clips) {
          for (const note of clip.notes) {
            this.visualNotes.push({
              note,
              trackIndex,
              trackColor: track.color,
              x: 0,
              y: 0,
              width: 0,
              height: this.config.noteHeight,
              layer,
              isPlaying: false,
              hasPlayed: false,
              animationProgress: 0,
            });
          }
        }
      } else if (track.type === 'audio') {
        for (const clip of track.clips) {
          this.visualAudioClips.push({
            clip,
            trackIndex,
            trackColor: track.color,
            x: 0,
            y: 0,
            width: 0,
            height: this.config.noteHeight * 5,
            layer,
            waveformPeaks: null,
            waveformDuration: 0,
          });
        }
      }

      trackIndex++;
    }
  }

  start(): void {
    if (this.animationFrameId !== null) return;
    this.render();
  }

  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  setWaveformData(waveforms: Map<string, { peaks: { min: number; max: number }[]; duration: number }>): void {
    for (const visualClip of this.visualAudioClips) {
      const waveform = waveforms.get(visualClip.clip.samplePath);
      if (waveform) {
        visualClip.waveformPeaks = waveform.peaks;
        visualClip.waveformDuration = waveform.duration;
        console.log(`Loaded waveform for clip "${visualClip.clip.name}": ${waveform.peaks.length} peaks, ${waveform.duration.toFixed(2)}s`);
      }
    }
  }

  setBeatsVisible(beats: number): void {
    this.config.beatsVisible = beats;
  }

  setShowPlayhead(show: boolean): void {
    this.showPlayhead = show;
  }

  setSwingAmount(amount: number): void {
    this.swingAmount = amount;
  }

  setSwingPreset(preset: keyof typeof SWING_PRESETS): void {
    this.swingAmount = SWING_PRESETS[preset];
  }

  getSwingAmount(): number {
    return this.swingAmount;
  }

  // Visual effects setters
  setChromaticAberration(enabled: boolean): void {
    this.effects.chromaticAberration = enabled;
  }

  setAberrationIntensity(intensity: number): void {
    this.effects.aberrationIntensity = intensity;
  }

  setNoteGlow(enabled: boolean): void {
    this.effects.noteGlow = enabled;
  }

  setGlowIntensity(intensity: number): void {
    this.effects.glowIntensity = intensity;
  }

  setParallaxEnabled(enabled: boolean): void {
    this.effects.parallaxEnabled = enabled;
  }

  setAnimationDuration(duration: number): void {
    this.config.noteAnimationDuration = duration;
  }

  setPlayedNoteOpacity(opacity: number): void {
    this.effects.playedNoteOpacity = opacity;
  }

  setMotionBlur(enabled: boolean): void {
    this.effects.motionBlur = enabled;
  }

  setMotionBlurAmount(amount: number): void {
    this.effects.motionBlurAmount = amount;
  }

  setRainbowMode(enabled: boolean): void {
    this.effects.rainbowMode = enabled;
  }

  setRainbowSpeed(speed: number): void {
    this.effects.rainbowSpeed = speed;
  }

  setPulseWithBeat(enabled: boolean): void {
    this.effects.pulseWithBeat = enabled;
  }

  setPulseIntensity(intensity: number): void {
    this.effects.pulseIntensity = intensity;
  }

  setNoteTrails(enabled: boolean): void {
    this.effects.noteTrails = enabled;
    if (!enabled) {
      this.trailHistory.clear();
    }
  }

  setTrailLength(length: number): void {
    this.effects.trailLength = length;
  }

  setScanline(enabled: boolean): void {
    this.effects.scanline = enabled;
  }

  setScanlineIntensity(intensity: number): void {
    this.effects.scanlineIntensity = intensity;
  }

  setVignette(enabled: boolean): void {
    this.effects.vignette = enabled;
  }

  setVignetteIntensity(intensity: number): void {
    this.effects.vignetteIntensity = intensity;
  }

  setBloomEffect(enabled: boolean): void {
    this.effects.bloomEffect = enabled;
  }

  setBloomIntensity(intensity: number): void {
    this.effects.bloomIntensity = intensity;
  }

  /**
   * Apply swing to a beat position.
   * Swing delays off-beat 16th notes (positions 0.25, 0.75, 1.25, 1.75, etc.)
   * A swing amount of 0.0833 creates a 66% swing (triplet feel).
   */
  private applySwing(beat: number): number {
    if (this.swingAmount === 0) return beat;

    // Get the position within the current beat (0-1)
    const beatFraction = beat % 1;

    // Determine which 16th note subdivision we're in (0-3)
    const sixteenth = Math.floor(beatFraction * 4);

    // Only swing the off-beat 16ths (positions 1 and 3 within each beat)
    // Position 0 = on the beat, 1 = first off-beat, 2 = on the 8th, 3 = second off-beat
    if (sixteenth === 1 || sixteenth === 3) {
      // Check if note is close to the grid position (within 1/32 note)
      const gridPosition = sixteenth * 0.25;
      const distanceFromGrid = Math.abs(beatFraction - gridPosition);

      if (distanceFromGrid < 0.0625) {
        // Apply swing - push the note later
        return beat + this.swingAmount;
      }
    }

    return beat;
  }

  getAudioClips(): { clip: { id: number; samplePath: string } }[] {
    return this.visualAudioClips;
  }

  private render = (): void => {
    const currentBeat = this.playback.getCurrentBeat();
    const deltaTime = this.playback.getDeltaTime();

    // Motion blur effect - don't fully clear, leave trails
    if (this.effects.motionBlur) {
      this.ctx.fillStyle = `rgba(10, 10, 10, ${1 - this.effects.motionBlurAmount})`;
    } else {
      this.ctx.fillStyle = '#0a0a0a';
    }
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Beat pulse effect - flash background on beat
    if (this.effects.pulseWithBeat) {
      const beatFraction = currentBeat % 1;
      if (beatFraction < 0.1) {
        const pulseAlpha = (1 - beatFraction / 0.1) * this.effects.pulseIntensity;
        this.ctx.fillStyle = `rgba(255, 255, 255, ${pulseAlpha})`;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    // Render grid and timeline
    this.renderGrid(currentBeat);

    // Update and render layers (back to front for proper depth)
    for (let layer = this.config.parallaxLayers - 1; layer >= 0; layer--) {
      this.renderLayer(layer, currentBeat, deltaTime);
    }

    // Render playhead on top (if enabled)
    if (this.showPlayhead) {
      this.renderPlayhead();
    }

    // Post-processing effects
    this.applyPostProcessing(currentBeat);

    // Schedule next frame
    this.animationFrameId = requestAnimationFrame(this.render);
  };

  private applyPostProcessing(_currentBeat: number): void {
    const { width, height } = this.canvas;

    // Scanline effect
    if (this.effects.scanline) {
      this.ctx.save();
      this.ctx.fillStyle = `rgba(0, 0, 0, ${this.effects.scanlineIntensity})`;
      for (let y = 0; y < height; y += 4) {
        this.ctx.fillRect(0, y, width, 2);
      }
      this.ctx.restore();
    }

    // Vignette effect
    if (this.effects.vignette) {
      const gradient = this.ctx.createRadialGradient(
        width / 2, height / 2, height * 0.3,
        width / 2, height / 2, height * 0.8
      );
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
      gradient.addColorStop(1, `rgba(0, 0, 0, ${this.effects.vignetteIntensity})`);
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(0, 0, width, height);
    }

    // Bloom effect (simple glow overlay)
    if (this.effects.bloomEffect) {
      this.ctx.save();
      this.ctx.globalCompositeOperation = 'screen';
      this.ctx.filter = `blur(${20 * this.effects.bloomIntensity}px)`;
      this.ctx.globalAlpha = this.effects.bloomIntensity * 0.3;
      this.ctx.drawImage(this.canvas, 0, 0);
      this.ctx.filter = 'none';
      this.ctx.restore();
    }
  }

  private renderGrid(currentBeat: number): void {
    const { width, height } = this.canvas;
    const playheadX = width / 2;
    const pixelsPerBeat = width / this.config.beatsVisible;

    // Calculate visible beat range
    const startBeat = Math.floor(currentBeat - this.config.beatsVisible / 2);
    const endBeat = Math.ceil(currentBeat + this.config.beatsVisible / 2);

    this.ctx.save();

    for (let beat = startBeat; beat <= endBeat; beat++) {
      const beatOffset = beat - currentBeat;
      const x = playheadX + beatOffset * pixelsPerBeat;

      if (x < 0 || x > width) continue;

      const isBar = beat % 4 === 0;
      const isMeasure = beat % 16 === 0;

      // Draw vertical grid line
      this.ctx.strokeStyle = isMeasure
        ? 'rgba(255, 255, 255, 0.2)'
        : isBar
        ? 'rgba(255, 255, 255, 0.1)'
        : 'rgba(255, 255, 255, 0.03)';
      this.ctx.lineWidth = isMeasure ? 1 : 0.5;
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, height);
      this.ctx.stroke();

      // Draw bar number for bars
      if (isBar && beat >= 0) {
        const barNumber = Math.floor(beat / 4) + 1;
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.font = '10px monospace';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(barNumber.toString(), x, height - 8);
      }
    }

    this.ctx.restore();
  }

  private renderPlayhead(): void {
    const { width, height } = this.canvas;
    const playheadX = width / 2;

    this.ctx.save();

    // Glow effect
    this.ctx.shadowColor = '#ffffff';
    this.ctx.shadowBlur = 15;

    // Main line
    this.ctx.strokeStyle = '#ffffff';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(playheadX, 0);
    this.ctx.lineTo(playheadX, height);
    this.ctx.stroke();

    // Triangle indicator at top
    this.ctx.fillStyle = '#ffffff';
    this.ctx.beginPath();
    this.ctx.moveTo(playheadX, 0);
    this.ctx.lineTo(playheadX - 8, 12);
    this.ctx.lineTo(playheadX + 8, 12);
    this.ctx.closePath();
    this.ctx.fill();

    this.ctx.restore();
  }

  private renderLayer(layer: number, currentBeat: number, deltaTime: number): void {
    const parallax = this.parallaxConfig[layer];

    // When parallax is disabled, use uniform settings for all layers
    const speed = this.effects.parallaxEnabled ? parallax.speed : 1.0;
    const scale = this.effects.parallaxEnabled ? parallax.scale : 1.0;
    const opacity = this.effects.parallaxEnabled ? parallax.opacity : 0.85;

    // Render audio clips in this layer
    for (const visualClip of this.visualAudioClips) {
      if (visualClip.layer !== layer) continue;
      this.updateAudioClipPosition(visualClip, currentBeat, speed);
      this.renderAudioClip(visualClip, scale, opacity);
    }

    // Render notes in this layer
    for (const visualNote of this.visualNotes) {
      if (visualNote.layer !== layer) continue;
      this.updateNotePosition(visualNote, currentBeat, deltaTime, speed);
      this.renderNote(visualNote, scale, opacity);
    }
  }

  private updateNotePosition(
    visualNote: VisualNote,
    currentBeat: number,
    deltaTime: number,
    parallaxSpeed: number
  ): void {
    const { note } = visualNote;
    const { width, height } = this.canvas;
    const playheadX = width / 2;
    const pixelsPerBeat = width / this.config.beatsVisible;

    // Apply swing to note timing
    const swungStartTime = this.applySwing(note.startTime);
    const swungEndTime = swungStartTime + note.duration;

    // Calculate Y position based on pitch (higher pitch = higher on screen)
    // MIDI notes typically range from ~24 (C1) to ~96 (C7) for most music
    const minPitch = 24;
    const maxPitch = 96;
    const pitchRange = maxPitch - minPitch;
    const normalizedPitch = clamp((note.pitch - minPitch) / pitchRange, 0, 1);

    // Map pitch to Y: high pitch at top (low Y), low pitch at bottom (high Y)
    const topMargin = 60;
    const bottomMargin = 40;
    const usableHeight = height - topMargin - bottomMargin;
    visualNote.y = topMargin + usableHeight * (1 - normalizedPitch);

    // Calculate X position with parallax (using swung time)
    const beatOffset = (swungStartTime - currentBeat) * parallaxSpeed;
    visualNote.x = playheadX + beatOffset * pixelsPerBeat;

    // Calculate width based on duration
    visualNote.width = note.duration * pixelsPerBeat * parallaxSpeed;

    // Determine play state (using swung times)
    const wasPlaying = visualNote.isPlaying;

    visualNote.isPlaying = currentBeat >= swungStartTime && currentBeat < swungEndTime;
    visualNote.hasPlayed = currentBeat >= swungEndTime;

    // Start animation when note begins playing
    if (visualNote.isPlaying && !wasPlaying) {
      visualNote.animationProgress = 0;
    }

    // Update animation progress
    if (visualNote.animationProgress < 1) {
      visualNote.animationProgress = clamp(
        visualNote.animationProgress + deltaTime / this.config.noteAnimationDuration,
        0,
        1
      );
    }
  }

  private updateAudioClipPosition(
    visualClip: VisualAudioClip,
    currentBeat: number,
    parallaxSpeed: number
  ): void {
    const { clip, trackIndex } = visualClip;
    const { width, height } = this.canvas;
    const playheadX = width / 2;
    const pixelsPerBeat = width / this.config.beatsVisible;

    // Calculate Y position
    const trackCount = this.getTrackCount();
    const usableHeight = height - 60;
    const trackSpacing = usableHeight / (trackCount + 1);
    visualClip.y = 30 + trackSpacing * (trackIndex + 1);

    // Calculate X position with parallax
    const beatOffset = (clip.startTime - currentBeat) * parallaxSpeed;
    visualClip.x = playheadX + beatOffset * pixelsPerBeat;

    // Calculate width based on duration
    visualClip.width = clip.duration * pixelsPerBeat * parallaxSpeed;
  }

  private renderNote(
    visualNote: VisualNote,
    scale: number,
    baseOpacity: number
  ): void {
    const { x, y, width, height, trackColor, isPlaying, hasPlayed, animationProgress } =
      visualNote;

    // Skip notes outside visible area
    if (x + width < 0 || x > this.canvas.width) return;

    // Get base color, apply rainbow mode if enabled
    let color = getAbletonColor(trackColor);
    if (this.effects.rainbowMode) {
      const time = performance.now() / 1000 * this.effects.rainbowSpeed;
      const hue = (time * 60 + visualNote.note.pitch * 5 + x * 0.5) % 360;
      color = this.hslToRgb(hue, 80, 60);
    }

    this.ctx.save();

    // Calculate animation effects
    let yOffset = 0;
    let scaleMultiplier = 1;
    let glowIntensity = 0;

    if (isPlaying) {
      // Animate down when playing - subtle drop with smooth easing
      const eased = easeOutCubic(animationProgress);
      yOffset = eased * 5;
      scaleMultiplier = 1 + (1 - animationProgress) * 0.15;
      glowIntensity = 1 - animationProgress * 0.3;
    } else if (animationProgress < 1 && hasPlayed) {
      // Continue animation after note ends - smooth return
      const eased = easeOutCubic(animationProgress);
      yOffset = lerp(5, 0, eased);
      scaleMultiplier = lerp(1.15, 1, eased);
    }

    // Apply opacity based on play state
    let opacity = baseOpacity;
    if (hasPlayed) {
      // Dim notes immediately when they finish playing
      opacity *= this.effects.playedNoteOpacity;
    }

    // Apply transformations
    const finalScale = scale * scaleMultiplier;
    const finalY = y + yOffset;
    const finalWidth = Math.max(width * finalScale, 4);
    const finalHeight = height * finalScale;

    // Glow effect when playing
    if (this.effects.noteGlow && glowIntensity > 0) {
      this.ctx.shadowColor = colorToCSS(color);
      this.ctx.shadowBlur = this.effects.glowIntensity * glowIntensity;
    }

    // Note trails effect
    if (this.effects.noteTrails) {
      const noteId = visualNote.note.id;
      let trail = this.trailHistory.get(noteId);
      if (!trail) {
        trail = [];
        this.trailHistory.set(noteId, trail);
      }

      // Add current position to trail
      trail.unshift({ x, y: finalY, opacity });

      // Limit trail length
      while (trail.length > this.effects.trailLength) {
        trail.pop();
      }

      // Draw trail (skip first one, that's the current note)
      for (let i = 1; i < trail.length; i++) {
        const t = trail[i];
        const trailOpacity = t.opacity * (1 - i / trail.length) * 0.5;
        const trailScale = finalScale * (1 - i / trail.length * 0.3);
        const trailWidth = finalWidth * trailScale / finalScale;
        const trailHeight = finalHeight * trailScale / finalScale;

        this.ctx.globalAlpha = trailOpacity;
        this.ctx.fillStyle = colorToCSS(color);
        this.roundRect(
          t.x,
          t.y - trailHeight / 2,
          trailWidth,
          trailHeight,
          3
        );
        this.ctx.fill();
      }
    }

    // Calculate chromatic aberration based on distance from center (playhead)
    const centerX = this.canvas.width / 2;
    const distanceFromCenter = x - centerX;
    const maxDistance = this.canvas.width / 2;
    const aberrationAmount = (distanceFromCenter / maxDistance) * this.effects.aberrationIntensity;

    // Draw chromatic aberration layers (red and cyan split)
    if (this.effects.chromaticAberration && Math.abs(aberrationAmount) > 0.5) {
      this.ctx.globalCompositeOperation = 'screen';

      // Red channel - offset in direction of movement
      this.ctx.globalAlpha = opacity * 0.4;
      this.ctx.fillStyle = `rgb(${Math.min(255, color.r + 100)}, 0, 0)`;
      this.roundRect(
        x + aberrationAmount,
        finalY - finalHeight / 2,
        finalWidth,
        finalHeight,
        3
      );
      this.ctx.fill();

      // Cyan/blue channel - offset opposite direction
      this.ctx.fillStyle = `rgb(0, ${Math.min(255, color.g + 50)}, ${Math.min(255, color.b + 100)})`;
      this.roundRect(
        x - aberrationAmount,
        finalY - finalHeight / 2,
        finalWidth,
        finalHeight,
        3
      );
      this.ctx.fill();

      this.ctx.globalCompositeOperation = 'source-over';
    }

    // Draw main note body
    this.ctx.globalAlpha = opacity;
    this.ctx.fillStyle = colorToCSS(color);
    this.roundRect(
      x,
      finalY - finalHeight / 2,
      finalWidth,
      finalHeight,
      3
    );
    this.ctx.fill();

    // Border
    this.ctx.shadowBlur = 0;
    this.ctx.strokeStyle = colorToCSS(lightenColor(color, 0.3));
    this.ctx.lineWidth = 1;
    this.ctx.stroke();

    this.ctx.restore();
  }

  private renderAudioClip(
    visualClip: VisualAudioClip,
    scale: number,
    opacity: number
  ): void {
    const { x, y, width, height, trackColor, waveformPeaks, clip } = visualClip;

    // Skip clips outside visible area
    if (x + width < 0 || x > this.canvas.width) return;

    const color = getAbletonColor(trackColor);

    this.ctx.save();
    this.ctx.globalAlpha = opacity;

    const finalHeight = height * scale;

    // Draw waveform - use real data if available, otherwise draw placeholder
    if (waveformPeaks && waveformPeaks.length > 0) {
      const sampleRange = clip.hiddenLoopEnd - clip.hiddenLoopStart;

      if (sampleRange > 0.0001) { // Use tolerance for floating point comparison
        // Get the full loop region peaks (loopStart to loopEnd)
        // Use tolerance for very small values that should be treated as 0
        const effectiveLoopStart = Math.abs(clip.loopStart) < 0.0001 ? 0 : clip.loopStart;
        const effectiveHiddenStart = Math.abs(clip.hiddenLoopStart) < 0.0001 ? 0 : clip.hiddenLoopStart;

        const loopStartRatio = Math.max(0, (effectiveLoopStart - effectiveHiddenStart) / sampleRange);
        const loopEndRatio = Math.min(1, (clip.loopEnd - effectiveHiddenStart) / sampleRange);
        const loopStartIndex = Math.floor(loopStartRatio * waveformPeaks.length);
        const loopEndIndex = Math.max(loopStartIndex + 1, Math.ceil(loopEndRatio * waveformPeaks.length));
        const loopPeaks = waveformPeaks.slice(loopStartIndex, loopEndIndex);

        if (loopPeaks.length > 0) {
          const loopLength = clip.loopEnd - effectiveLoopStart;
          const startRelative = clip.startRelative || 0;
          const pixelsPerBeat = width / clip.duration;

          if (clip.isLooped && loopLength > 0) {
            // Looped clip - need to handle startRelative offset
            // startRelative is the offset into the loop where playback begins

            let currentX = x;
            let remainingDuration = clip.duration;
            let isFirstIteration = true;

            while (remainingDuration > 0.001) {
              let iterationStartInLoop: number;
              let iterationLength: number;

              if (isFirstIteration && startRelative > 0) {
                // First iteration starts at startRelative offset
                iterationStartInLoop = startRelative;
                iterationLength = Math.min(loopLength - startRelative, remainingDuration);
                isFirstIteration = false;
              } else {
                // Subsequent iterations start from beginning of loop
                iterationStartInLoop = 0;
                iterationLength = Math.min(loopLength, remainingDuration);
              }

              // Calculate which portion of loopPeaks to display
              const peakStartRatio = iterationStartInLoop / loopLength;
              const peakEndRatio = (iterationStartInLoop + iterationLength) / loopLength;
              const peakStartIdx = Math.floor(peakStartRatio * loopPeaks.length);
              const peakEndIdx = Math.ceil(peakEndRatio * loopPeaks.length);
              const iterationPeaks = loopPeaks.slice(peakStartIdx, peakEndIdx);

              const iterationWidth = iterationLength * pixelsPerBeat;

              // Skip if outside visible area
              if (currentX + iterationWidth >= 0 && currentX <= this.canvas.width) {
                if (iterationPeaks.length > 0) {
                  this.drawRawWaveform(currentX, y, iterationWidth, finalHeight, iterationPeaks, color, opacity);
                }
              }

              currentX += iterationWidth;
              remainingDuration -= iterationLength;

              // Safety check to prevent infinite loop
              if (iterationLength <= 0) break;
            }
          } else if (loopLength > 0) {
            // Non-looped clip - show the portion that plays, accounting for startRelative
            // For non-warped clips, loopStart/loopEnd are in SECONDS, not beats
            // For warped clips, they're in beats
            const startOffset = startRelative;

            if (clip.isWarped) {
              // Warped: loopLength is in beats, sample is time-stretched
              const availableInLoop = loopLength - startOffset;
              const peakStartRatio = startOffset / loopLength;
              const peakEndRatio = Math.min(1, (startOffset + Math.min(clip.duration, availableInLoop)) / loopLength);
              const peakStartIdx = Math.floor(peakStartRatio * loopPeaks.length);
              const peakEndIdx = Math.ceil(peakEndRatio * loopPeaks.length);
              const displayPeaks = loopPeaks.slice(peakStartIdx, peakEndIdx);

              if (displayPeaks.length > 0) {
                this.drawRawWaveform(x, y, width, finalHeight, displayPeaks, color, opacity);
              }
            } else {
              // Non-warped: loopLength is in SECONDS, sample plays at original speed
              // Convert seconds to beats using project tempo
              const tempo = this.project?.tempo || 120;
              const loopLengthBeats = loopLength * tempo / 60; // seconds to beats
              const startOffsetBeats = startOffset * tempo / 60;
              const availableBeats = loopLengthBeats - startOffsetBeats;

              // Sample plays for its duration in beats, or until clip ends
              const audioPlayLength = Math.min(clip.duration, availableBeats);
              const audioWidth = audioPlayLength * pixelsPerBeat;

              // Show the portion from startOffset (still use ratio within the sample)
              const peakStartRatio = startOffset / loopLength; // ratio in seconds space
              const peakEndRatio = Math.min(1, (startOffset + (audioPlayLength * 60 / tempo)) / loopLength);
              const peakStartIdx = Math.floor(peakStartRatio * loopPeaks.length);
              const peakEndIdx = Math.ceil(peakEndRatio * loopPeaks.length);
              const displayPeaks = loopPeaks.slice(peakStartIdx, peakEndIdx);

              if (displayPeaks.length > 0) {
                this.drawRawWaveform(x, y, audioWidth, finalHeight, displayPeaks, color, opacity);
              }
            }
          } else {
            // Fallback - display full loop peaks
            this.drawRawWaveform(x, y, width, finalHeight, loopPeaks, color, opacity);
          }
        } else {
          // Empty slice, use full waveform (shouldn't happen normally)
          this.drawRawWaveform(x, y, width, finalHeight, waveformPeaks, color, opacity);
        }
      } else {
        // sampleRange is 0 or negative - likely non-warped clip with same start/end
        // Use full waveform
        this.drawRawWaveform(x, y, width, finalHeight, waveformPeaks, color, opacity);
      }
    } else {
      // No waveform data - draw a placeholder rectangle
      this.ctx.fillStyle = colorToCSS(color, opacity * 0.3);
      this.roundRect(x, y - finalHeight / 2, width, finalHeight, 3);
      this.ctx.fill();
    }

    this.ctx.restore();
  }

  private drawRawWaveform(
    x: number,
    centerY: number,
    width: number,
    height: number,
    peaks: { min: number; max: number }[],
    color: { r: number; g: number; b: number },
    opacity: number
  ): void {
    const playheadX = this.canvas.width / 2;
    const peaksToShow = peaks.length;
    const pixelsPerPeak = width / peaksToShow;

    // Draw waveform with bulge effect near playhead
    this.ctx.fillStyle = colorToCSS(color, opacity * 0.9);
    this.ctx.beginPath();

    // Draw top half (max values)
    this.ctx.moveTo(x, centerY);
    for (let i = 0; i < peaksToShow; i++) {
      const px = x + i * pixelsPerPeak;

      // Calculate distance from playhead for bulge effect
      const distFromPlayhead = Math.abs(px - playheadX);
      const bulgeRadius = 30;
      const bulgeAmount = distFromPlayhead < bulgeRadius
        ? 1 + 0.4 * (1 - distFromPlayhead / bulgeRadius)
        : 1;

      const py = centerY - peaks[i].max * height * 0.5 * bulgeAmount;
      this.ctx.lineTo(px, py);
    }

    // Draw bottom half (min values) in reverse
    for (let i = peaksToShow - 1; i >= 0; i--) {
      const px = x + i * pixelsPerPeak;

      const distFromPlayhead = Math.abs(px - playheadX);
      const bulgeRadius = 30;
      const bulgeAmount = distFromPlayhead < bulgeRadius
        ? 1 + 0.4 * (1 - distFromPlayhead / bulgeRadius)
        : 1;

      const py = centerY - peaks[i].min * height * 0.5 * bulgeAmount;
      this.ctx.lineTo(px, py);
    }

    this.ctx.closePath();
    this.ctx.fill();
  }

  private roundRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    this.ctx.beginPath();
    this.ctx.moveTo(x + radius, y);
    this.ctx.lineTo(x + width - radius, y);
    this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    this.ctx.lineTo(x + width, y + height - radius);
    this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    this.ctx.lineTo(x + radius, y + height);
    this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    this.ctx.lineTo(x, y + radius);
    this.ctx.quadraticCurveTo(x, y, x + radius, y);
    this.ctx.closePath();
  }

  private getTrackCount(): number {
    if (!this.project) return 1;
    return this.project.tracks.filter(
      (t): t is MidiTrack | AudioTrack => t.type === 'midi' || t.type === 'audio'
    ).length;
  }

  getPlaybackController(): PlaybackController {
    return this.playback;
  }

  // Convert HSL to RGB color
  private hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
    s /= 100;
    l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;

    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }

    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255),
    };
  }
}
