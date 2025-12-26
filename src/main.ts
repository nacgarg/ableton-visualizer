import { ALSParser } from './parser/ALSParser';
import { Renderer } from './renderer/Renderer';
import { PlaybackController } from './playback/PlaybackController';
import { AudioFileLoader } from './audio/AudioFileLoader';
import { AudioPlayer } from './audio/AudioPlayer';
import { LiveWaveform } from './audio/LiveWaveform';
import type { ALSProject, MidiTrack, AudioTrack } from './types/als';

class App {
  private parser: ALSParser;
  private playback: PlaybackController;
  private renderer: Renderer;
  private audioLoader: AudioFileLoader;
  private audioPlayer: AudioPlayer;
  private liveWaveform: LiveWaveform;
  private project: ALSProject | null = null;
  private mouseIdleTimeout: number | null = null;

  // UI Elements
  private uploadBtn: HTMLButtonElement;
  private folderBtn: HTMLButtonElement;
  private addSamplesBtn: HTMLButtonElement;
  private alsInput: HTMLInputElement;
  private fileName: HTMLSpanElement;
  private playBtn: HTMLButtonElement;
  private stopBtn: HTMLButtonElement;
  private timeDisplay: HTMLSpanElement;
  private tempoDisplay: HTMLSpanElement;
  private trackCount: HTMLSpanElement;
  private canvas: HTMLCanvasElement;
  private liveWaveformCanvas: HTMLCanvasElement;
  private dropOverlay: HTMLElement;
  private zoomSlider: HTMLInputElement;
  private zoomValue: HTMLSpanElement;
  private showPlayheadCheckbox: HTMLInputElement;
  private swingSelect: HTMLSelectElement;

  // Audio playback UI Elements
  private loadAudioBtn: HTMLButtonElement;
  private audioInput: HTMLInputElement;
  private audioFileName: HTMLSpanElement;
  private measureOffsetInput: HTMLInputElement;
  private volumeSlider: HTMLInputElement;

  // Header/Settings UI Elements
  private appHeader: HTMLElement;
  private hideHeaderBtn: HTMLButtonElement;
  private showHeaderBtn: HTMLButtonElement;
  private visualSettingsBtn: HTMLButtonElement;
  private visualSettingsPanel: HTMLElement;
  private closeSettingsBtn: HTMLButtonElement;

  // Visual settings controls
  private chromaticAberrationCheckbox: HTMLInputElement;
  private aberrationIntensitySlider: HTMLInputElement;
  private aberrationValueSpan: HTMLSpanElement;
  private noteGlowCheckbox: HTMLInputElement;
  private glowIntensitySlider: HTMLInputElement;
  private glowValueSpan: HTMLSpanElement;
  private parallaxEnabledCheckbox: HTMLInputElement;
  private animationSpeedSlider: HTMLInputElement;
  private animationValueSpan: HTMLSpanElement;
  private playedOpacitySlider: HTMLInputElement;
  private opacityValueSpan: HTMLSpanElement;

  // New visual effects controls
  private rainbowModeCheckbox: HTMLInputElement;
  private rainbowSpeedSlider: HTMLInputElement;
  private rainbowValueSpan: HTMLSpanElement;
  private noteTrailsCheckbox: HTMLInputElement;
  private trailLengthSlider: HTMLInputElement;
  private trailValueSpan: HTMLSpanElement;
  private motionBlurCheckbox: HTMLInputElement;
  private motionBlurAmountSlider: HTMLInputElement;
  private motionBlurValueSpan: HTMLSpanElement;
  private pulseBeatCheckbox: HTMLInputElement;
  private pulseIntensitySlider: HTMLInputElement;
  private pulseValueSpan: HTMLSpanElement;
  private scanlineCheckbox: HTMLInputElement;
  private scanlineIntensitySlider: HTMLInputElement;
  private scanlineValueSpan: HTMLSpanElement;
  private vignetteCheckbox: HTMLInputElement;
  private vignetteIntensitySlider: HTMLInputElement;
  private vignetteValueSpan: HTMLSpanElement;
  private bloomEffectCheckbox: HTMLInputElement;
  private bloomIntensitySlider: HTMLInputElement;
  private bloomValueSpan: HTMLSpanElement;

  constructor() {
    this.parser = new ALSParser();
    this.playback = new PlaybackController();
    this.audioLoader = new AudioFileLoader();
    this.audioPlayer = new AudioPlayer(this.playback);

    // Get UI elements
    this.uploadBtn = document.getElementById('upload-btn') as HTMLButtonElement;
    this.folderBtn = document.getElementById('folder-btn') as HTMLButtonElement;
    this.addSamplesBtn = document.getElementById('add-samples-btn') as HTMLButtonElement;
    this.alsInput = document.getElementById('als-input') as HTMLInputElement;
    this.fileName = document.getElementById('file-name') as HTMLSpanElement;
    this.playBtn = document.getElementById('play-btn') as HTMLButtonElement;
    this.stopBtn = document.getElementById('stop-btn') as HTMLButtonElement;
    this.timeDisplay = document.getElementById('time-display') as HTMLSpanElement;
    this.tempoDisplay = document.getElementById('tempo-display') as HTMLSpanElement;
    this.trackCount = document.getElementById('track-count') as HTMLSpanElement;
    this.canvas = document.getElementById('visualizer') as HTMLCanvasElement;
    this.liveWaveformCanvas = document.getElementById('live-waveform') as HTMLCanvasElement;
    this.dropOverlay = document.getElementById('drop-overlay') as HTMLElement;
    this.zoomSlider = document.getElementById('zoom-slider') as HTMLInputElement;
    this.zoomValue = document.getElementById('zoom-value') as HTMLSpanElement;
    this.showPlayheadCheckbox = document.getElementById('show-playhead') as HTMLInputElement;
    this.swingSelect = document.getElementById('swing-select') as HTMLSelectElement;

    // Audio playback UI elements
    this.loadAudioBtn = document.getElementById('load-audio-btn') as HTMLButtonElement;
    this.audioInput = document.getElementById('audio-input') as HTMLInputElement;
    this.audioFileName = document.getElementById('audio-file-name') as HTMLSpanElement;
    this.measureOffsetInput = document.getElementById('measure-offset') as HTMLInputElement;
    this.volumeSlider = document.getElementById('volume-slider') as HTMLInputElement;

    // Header/Settings UI elements
    this.appHeader = document.getElementById('app-header') as HTMLElement;
    this.hideHeaderBtn = document.getElementById('hide-header-btn') as HTMLButtonElement;
    this.showHeaderBtn = document.getElementById('show-header-btn') as HTMLButtonElement;
    this.visualSettingsBtn = document.getElementById('visual-settings-btn') as HTMLButtonElement;
    this.visualSettingsPanel = document.getElementById('visual-settings') as HTMLElement;
    this.closeSettingsBtn = document.getElementById('close-settings') as HTMLButtonElement;

    // Visual settings controls
    this.chromaticAberrationCheckbox = document.getElementById('chromatic-aberration') as HTMLInputElement;
    this.aberrationIntensitySlider = document.getElementById('aberration-intensity') as HTMLInputElement;
    this.aberrationValueSpan = document.getElementById('aberration-value') as HTMLSpanElement;
    this.noteGlowCheckbox = document.getElementById('note-glow') as HTMLInputElement;
    this.glowIntensitySlider = document.getElementById('glow-intensity') as HTMLInputElement;
    this.glowValueSpan = document.getElementById('glow-value') as HTMLSpanElement;
    this.parallaxEnabledCheckbox = document.getElementById('parallax-enabled') as HTMLInputElement;
    this.animationSpeedSlider = document.getElementById('animation-speed') as HTMLInputElement;
    this.animationValueSpan = document.getElementById('animation-value') as HTMLSpanElement;
    this.playedOpacitySlider = document.getElementById('played-opacity') as HTMLInputElement;
    this.opacityValueSpan = document.getElementById('opacity-value') as HTMLSpanElement;

    // New visual effects controls
    this.rainbowModeCheckbox = document.getElementById('rainbow-mode') as HTMLInputElement;
    this.rainbowSpeedSlider = document.getElementById('rainbow-speed') as HTMLInputElement;
    this.rainbowValueSpan = document.getElementById('rainbow-value') as HTMLSpanElement;
    this.noteTrailsCheckbox = document.getElementById('note-trails') as HTMLInputElement;
    this.trailLengthSlider = document.getElementById('trail-length') as HTMLInputElement;
    this.trailValueSpan = document.getElementById('trail-value') as HTMLSpanElement;
    this.motionBlurCheckbox = document.getElementById('motion-blur') as HTMLInputElement;
    this.motionBlurAmountSlider = document.getElementById('motion-blur-amount') as HTMLInputElement;
    this.motionBlurValueSpan = document.getElementById('motion-blur-value') as HTMLSpanElement;
    this.pulseBeatCheckbox = document.getElementById('pulse-beat') as HTMLInputElement;
    this.pulseIntensitySlider = document.getElementById('pulse-intensity') as HTMLInputElement;
    this.pulseValueSpan = document.getElementById('pulse-value') as HTMLSpanElement;
    this.scanlineCheckbox = document.getElementById('scanline') as HTMLInputElement;
    this.scanlineIntensitySlider = document.getElementById('scanline-intensity') as HTMLInputElement;
    this.scanlineValueSpan = document.getElementById('scanline-value') as HTMLSpanElement;
    this.vignetteCheckbox = document.getElementById('vignette') as HTMLInputElement;
    this.vignetteIntensitySlider = document.getElementById('vignette-intensity') as HTMLInputElement;
    this.vignetteValueSpan = document.getElementById('vignette-value') as HTMLSpanElement;
    this.bloomEffectCheckbox = document.getElementById('bloom-effect') as HTMLInputElement;
    this.bloomIntensitySlider = document.getElementById('bloom-intensity') as HTMLInputElement;
    this.bloomValueSpan = document.getElementById('bloom-value') as HTMLSpanElement;

    // Initialize renderer
    this.renderer = new Renderer(this.canvas, this.playback);

    // Initialize live waveform visualizer
    this.liveWaveform = new LiveWaveform(this.liveWaveformCanvas, this.audioPlayer);
    this.liveWaveform.start();

    this.bindEvents();
    this.startUIUpdateLoop();
  }

  private bindEvents(): void {
    // File upload via button
    this.uploadBtn.addEventListener('click', () => {
      this.alsInput.click();
    });

    this.alsInput.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        await this.loadFile(file);
      }
    });

    // Folder selection for audio files
    this.folderBtn.addEventListener('click', async () => {
      await this.loadProjectFolder(false);
    });

    // Add additional sample folders
    this.addSamplesBtn.addEventListener('click', async () => {
      await this.loadProjectFolder(true);
    });

    // Drag and drop
    document.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropOverlay.classList.add('active');
    });

    document.addEventListener('dragleave', (e) => {
      if (e.relatedTarget === null) {
        this.dropOverlay.classList.remove('active');
      }
    });

    document.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.dropOverlay.classList.remove('active');

      const file = e.dataTransfer?.files[0];
      if (file && file.name.endsWith('.als')) {
        await this.loadFile(file);
      }
    });

    // Transport controls
    this.playBtn.addEventListener('click', () => {
      if (this.playback.getIsPlaying()) {
        this.playback.pause();
        this.audioPlayer.pause();
        this.playBtn.textContent = 'Play';
        this.playBtn.classList.remove('playing');
      } else {
        this.playback.play();
        this.audioPlayer.play();
        this.playBtn.textContent = 'Pause';
        this.playBtn.classList.add('playing');
      }
    });

    this.stopBtn.addEventListener('click', () => {
      this.playback.stop();
      this.audioPlayer.stop();
      this.playBtn.textContent = 'Play';
      this.playBtn.classList.remove('playing');
    });

    // Audio file loading
    this.loadAudioBtn.addEventListener('click', () => {
      this.audioInput.click();
    });

    this.audioInput.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        this.audioFileName.textContent = 'Loading...';
        const success = await this.audioPlayer.loadFile(file);
        if (success) {
          this.audioFileName.textContent = file.name;
          // Apply current offset
          const offset = parseFloat(this.measureOffsetInput.value) || 0;
          this.audioPlayer.setMeasureOffset(offset);
        } else {
          this.audioFileName.textContent = 'Failed to load';
        }
      }
    });

    // Measure offset (supports fractional bars: 10.5 = 10 bars + 2 beats)
    this.measureOffsetInput.addEventListener('change', () => {
      const offset = parseFloat(this.measureOffsetInput.value) || 0;
      this.audioPlayer.setMeasureOffset(offset);

      // Re-sync audio position
      this.audioPlayer.seek(this.playback.getCurrentBeat());
    });

    // Volume control
    this.volumeSlider.addEventListener('input', () => {
      const volume = parseInt(this.volumeSlider.value) / 100;
      this.audioPlayer.setVolume(volume);
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.project) {
        e.preventDefault();
        this.playBtn.click();
      } else if (e.code === 'Home' && this.project) {
        this.seekTo(0);
      } else if (e.code === 'End' && this.project) {
        this.seekTo(this.playback.getDuration());
      } else if (e.code === 'ArrowLeft' && this.project) {
        this.seekTo(this.playback.getCurrentBeat() - 4);
      } else if (e.code === 'ArrowRight' && this.project) {
        this.seekTo(this.playback.getCurrentBeat() + 4);
      }
    });

    // Click on canvas to seek
    this.canvas.addEventListener('click', (e) => {
      if (!this.project) return;

      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const centerX = this.canvas.width / 2;
      const beatsVisible = parseInt(this.zoomSlider.value);
      const pixelsPerBeat = this.canvas.width / beatsVisible;

      const beatOffset = (x - centerX) / pixelsPerBeat;
      const newBeat = this.playback.getCurrentBeat() + beatOffset;
      this.seekTo(Math.max(0, newBeat));
    });

    // Zoom slider
    this.zoomSlider.addEventListener('input', () => {
      const beats = parseInt(this.zoomSlider.value);
      this.zoomValue.textContent = String(beats);
      this.renderer.setBeatsVisible(beats);
    });

    // Playhead visibility toggle
    this.showPlayheadCheckbox.addEventListener('change', () => {
      this.renderer.setShowPlayhead(this.showPlayheadCheckbox.checked);
    });

    // Swing control
    this.swingSelect.addEventListener('change', () => {
      const preset = this.swingSelect.value as 'none' | 'light' | 'medium' | 'heavy';
      this.renderer.setSwingPreset(preset);
    });

    // Apply default swing on init
    this.renderer.setSwingPreset('medium');

    // Header visibility
    this.hideHeaderBtn.addEventListener('click', () => {
      this.appHeader.classList.add('hidden');
      this.showHeaderBtn.classList.remove('hidden');
      this.visualSettingsPanel.classList.add('hidden');
    });

    this.showHeaderBtn.addEventListener('click', () => {
      this.appHeader.classList.remove('hidden');
      this.showHeaderBtn.classList.add('hidden');
    });

    // Visual settings panel
    this.visualSettingsBtn.addEventListener('click', () => {
      this.visualSettingsPanel.classList.toggle('hidden');
    });

    this.closeSettingsBtn.addEventListener('click', () => {
      this.visualSettingsPanel.classList.add('hidden');
    });

    // Chromatic aberration
    this.chromaticAberrationCheckbox.addEventListener('change', () => {
      this.renderer.setChromaticAberration(this.chromaticAberrationCheckbox.checked);
    });

    this.aberrationIntensitySlider.addEventListener('input', () => {
      const value = parseInt(this.aberrationIntensitySlider.value);
      this.aberrationValueSpan.textContent = String(value);
      this.renderer.setAberrationIntensity(value);
    });

    // Note glow
    this.noteGlowCheckbox.addEventListener('change', () => {
      this.renderer.setNoteGlow(this.noteGlowCheckbox.checked);
    });

    this.glowIntensitySlider.addEventListener('input', () => {
      const value = parseInt(this.glowIntensitySlider.value);
      this.glowValueSpan.textContent = String(value);
      this.renderer.setGlowIntensity(value);
    });

    // Parallax
    this.parallaxEnabledCheckbox.addEventListener('change', () => {
      this.renderer.setParallaxEnabled(this.parallaxEnabledCheckbox.checked);
    });

    // Animation speed
    this.animationSpeedSlider.addEventListener('input', () => {
      const value = parseInt(this.animationSpeedSlider.value);
      this.animationValueSpan.textContent = `${value}ms`;
      this.renderer.setAnimationDuration(value);
    });

    // Played note opacity
    this.playedOpacitySlider.addEventListener('input', () => {
      const value = parseInt(this.playedOpacitySlider.value);
      this.opacityValueSpan.textContent = `${value}%`;
      this.renderer.setPlayedNoteOpacity(value / 100);
    });

    // Keyboard shortcut for header toggle
    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Don't trigger if typing in an input
        if (document.activeElement?.tagName === 'INPUT') return;

        if (this.appHeader.classList.contains('hidden')) {
          this.appHeader.classList.remove('hidden');
          this.showHeaderBtn.classList.add('hidden');
        } else {
          this.appHeader.classList.add('hidden');
          this.showHeaderBtn.classList.remove('hidden');
          this.visualSettingsPanel.classList.add('hidden');
        }
      }
    });

    // Rainbow mode
    this.rainbowModeCheckbox.addEventListener('change', () => {
      this.renderer.setRainbowMode(this.rainbowModeCheckbox.checked);
    });

    this.rainbowSpeedSlider.addEventListener('input', () => {
      const value = parseFloat(this.rainbowSpeedSlider.value);
      this.rainbowValueSpan.textContent = `${value}x`;
      this.renderer.setRainbowSpeed(value);
    });

    // Note trails
    this.noteTrailsCheckbox.addEventListener('change', () => {
      this.renderer.setNoteTrails(this.noteTrailsCheckbox.checked);
    });

    this.trailLengthSlider.addEventListener('input', () => {
      const value = parseInt(this.trailLengthSlider.value);
      this.trailValueSpan.textContent = String(value);
      this.renderer.setTrailLength(value);
    });

    // Motion blur
    this.motionBlurCheckbox.addEventListener('change', () => {
      this.renderer.setMotionBlur(this.motionBlurCheckbox.checked);
    });

    this.motionBlurAmountSlider.addEventListener('input', () => {
      const value = parseFloat(this.motionBlurAmountSlider.value);
      this.motionBlurValueSpan.textContent = value.toFixed(2);
      this.renderer.setMotionBlurAmount(value);
    });

    // Pulse with beat
    this.pulseBeatCheckbox.addEventListener('change', () => {
      this.renderer.setPulseWithBeat(this.pulseBeatCheckbox.checked);
    });

    this.pulseIntensitySlider.addEventListener('input', () => {
      const value = parseFloat(this.pulseIntensitySlider.value);
      this.pulseValueSpan.textContent = value.toFixed(2);
      this.renderer.setPulseIntensity(value);
    });

    // Scanlines
    this.scanlineCheckbox.addEventListener('change', () => {
      this.renderer.setScanline(this.scanlineCheckbox.checked);
    });

    this.scanlineIntensitySlider.addEventListener('input', () => {
      const value = parseFloat(this.scanlineIntensitySlider.value);
      this.scanlineValueSpan.textContent = value.toFixed(2);
      this.renderer.setScanlineIntensity(value);
    });

    // Vignette
    this.vignetteCheckbox.addEventListener('change', () => {
      this.renderer.setVignette(this.vignetteCheckbox.checked);
    });

    this.vignetteIntensitySlider.addEventListener('input', () => {
      const value = parseFloat(this.vignetteIntensitySlider.value);
      this.vignetteValueSpan.textContent = value.toFixed(2);
      this.renderer.setVignetteIntensity(value);
    });

    // Bloom effect
    this.bloomEffectCheckbox.addEventListener('change', () => {
      this.renderer.setBloomEffect(this.bloomEffectCheckbox.checked);
    });

    this.bloomIntensitySlider.addEventListener('input', () => {
      const value = parseFloat(this.bloomIntensitySlider.value);
      this.bloomValueSpan.textContent = value.toFixed(1);
      this.renderer.setBloomIntensity(value);
    });

    // Show header button on mouse movement (only when header is hidden)
    document.addEventListener('mousemove', () => {
      this.onMouseActivity();
    });
  }

  private onMouseActivity(): void {
    // Only show button if header is hidden
    if (!this.appHeader.classList.contains('hidden')) return;

    // Show the button
    this.showHeaderBtn.classList.add('visible');

    // Clear existing timeout
    if (this.mouseIdleTimeout !== null) {
      clearTimeout(this.mouseIdleTimeout);
    }

    // Hide after 2 seconds of no movement
    this.mouseIdleTimeout = window.setTimeout(() => {
      this.showHeaderBtn.classList.remove('visible');
    }, 2000);
  }

  private seekTo(beat: number): void {
    this.playback.seek(beat);
    this.audioPlayer.seek(beat);
  }

  private async loadFile(file: File): Promise<void> {
    try {
      this.fileName.textContent = 'Loading...';

      this.project = await this.parser.parse(file);

      // Update UI
      this.fileName.textContent = file.name;
      this.tempoDisplay.textContent = `${this.project.tempo.toFixed(1)} BPM`;

      const midiTracks = this.project.tracks.filter(
        (t): t is MidiTrack => t.type === 'midi'
      );
      const audioTracks = this.project.tracks.filter(
        (t): t is AudioTrack => t.type === 'audio'
      );
      const totalNotes = midiTracks.reduce(
        (sum, t) => sum + t.clips.reduce((s, c) => s + c.notes.length, 0),
        0
      );
      const totalAudioClips = audioTracks.reduce(
        (sum, t) => sum + t.clips.length,
        0
      );

      this.trackCount.textContent = `${midiTracks.length} MIDI, ${audioTracks.length} Audio tracks | ${totalNotes} notes | ${totalAudioClips} audio clips`;

      // Enable controls
      this.playBtn.disabled = false;
      this.stopBtn.disabled = false;
      this.addSamplesBtn.disabled = false;

      // Setup playback
      this.playback.setTempo(this.project.tempo);
      this.playback.setDuration(this.project.duration);
      this.playback.stop();

      // Load into renderer
      this.renderer.loadProject(this.project);
      this.renderer.start();

      console.log('Project loaded:', this.project);
    } catch (error) {
      console.error('Failed to load project:', error);
      this.fileName.textContent = 'Error loading file';
      alert('Failed to load Ableton Live Set. Make sure it\'s a valid .als file.');
    }
  }

  private async loadProjectFolder(addToExisting: boolean): Promise<void> {
    try {
      const btnToUpdate = addToExisting ? this.addSamplesBtn : this.folderBtn;
      btnToUpdate.textContent = 'Selecting...';
      const { success, alsFile } = await this.audioLoader.selectProjectFolder(addToExisting);

      if (!success) {
        this.updateFolderButtonText();
        return;
      }

      // If we found an .als file and don't have a project loaded, load it
      if (alsFile && !this.project) {
        await this.loadFile(alsFile);
      }

      // If still no project, just update button and return
      if (!this.project) {
        this.updateFolderButtonText();
        return;
      }

      this.folderBtn.textContent = 'Loading waveforms...';

      // Get all audio clips from the project
      const audioTracks = this.project.tracks.filter(
        (t): t is AudioTrack => t.type === 'audio'
      );
      const allClips = audioTracks.flatMap(t => t.clips);

      console.log(`Loading waveforms for ${allClips.length} audio clips...`);

      // Load waveforms
      const { waveforms, stats } = await this.audioLoader.loadWaveformsForClips(allClips);

      console.log(`Loaded ${waveforms.size} waveforms`);

      // Pass waveforms to renderer
      this.renderer.setWaveformData(waveforms);

      // Update button text with stats
      const folderCount = this.audioLoader.getSelectedFolderCount();
      this.folderBtn.textContent = `${stats.loaded} loaded`;
      if (stats.notFound > 0 || stats.decodeFailed > 0) {
        this.addSamplesBtn.textContent = `+ Add (${stats.notFound} missing)`;
        this.addSamplesBtn.title = `${stats.notFound} files not found, ${stats.decodeFailed} failed to decode. Add more sample folders.`;
      } else {
        this.addSamplesBtn.textContent = '+ Add Samples';
      }
      if (folderCount > 1) {
        this.folderBtn.title = `${folderCount} folders selected`;
      }
    } catch (error) {
      console.error('Failed to load waveforms:', error);
      this.updateFolderButtonText();
    }
  }

  private updateFolderButtonText(): void {
    const folderCount = this.audioLoader.getSelectedFolderCount();
    if (folderCount === 0) {
      this.folderBtn.textContent = 'Load Project Folder';
      this.addSamplesBtn.textContent = '+ Add Samples';
    } else {
      this.folderBtn.textContent = `${folderCount} folder${folderCount > 1 ? 's' : ''}`;
    }
  }

  private startUIUpdateLoop(): void {
    const update = () => {
      if (this.project) {
        this.timeDisplay.textContent = this.playback.formatTime();
      }
      requestAnimationFrame(update);
    };
    update();
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new App();
});
