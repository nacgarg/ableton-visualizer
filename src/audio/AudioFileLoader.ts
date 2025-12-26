import type { AudioClip } from '../types/als';
import { decodeAIFF, aiffToAudioBuffer } from './aiffDecoder';

// Type definitions for File System Access API
declare global {
  interface Window {
    showDirectoryPicker(options?: { mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
  }

  interface FileSystemDirectoryHandle {
    values(): AsyncIterableIterator<FileSystemHandle>;
    getFileHandle(name: string): Promise<FileSystemFileHandle>;
    getDirectoryHandle(name: string): Promise<FileSystemDirectoryHandle>;
  }

  interface FileSystemFileHandle {
    getFile(): Promise<File>;
  }
}

export interface WaveformData {
  peaks: { min: number; max: number }[];
  duration: number;
  sampleRate: number;
}

export interface LoadStats {
  loaded: number;
  notFound: number;
  decodeFailed: number;
}

export class AudioFileLoader {
  private directoryHandles: FileSystemDirectoryHandle[] = [];
  private audioContext: AudioContext | null = null;
  private waveformCache: Map<string, WaveformData> = new Map();
  private loadStats: LoadStats = { loaded: 0, notFound: 0, decodeFailed: 0 };

  async selectProjectFolder(addToExisting = false): Promise<{ success: boolean; alsFile?: File }> {
    // Check if the File System Access API is supported
    if (!('showDirectoryPicker' in window)) {
      alert('Folder selection is not supported in this browser. Please use Chrome, Edge, or another Chromium-based browser.');
      return { success: false };
    }

    try {
      // Use the File System Access API to select a directory
      const handle = await window.showDirectoryPicker({
        mode: 'read',
      });

      if (!addToExisting) {
        this.directoryHandles = [];
      }

      this.directoryHandles.push(handle);
      console.log('Selected folder:', handle.name, `(${this.directoryHandles.length} total folders)`);

      // Look for .als file in the folder (for auto-loading)
      let alsFile: File | undefined;
      if (!addToExisting) {
        try {
          for await (const entry of handle.values()) {
            if (entry.kind === 'file' && entry.name.endsWith('.als')) {
              alsFile = await (entry as FileSystemFileHandle).getFile();
              console.log('Found .als file:', alsFile.name);
              break;
            }
          }
        } catch {
          // Couldn't search for .als file
        }
      }

      return { success: true, alsFile };
    } catch (err) {
      // User cancelled or API not supported
      console.log('Folder selection cancelled or not supported:', err);
      return { success: false };
    }
  }

  getSelectedFolderCount(): number {
    return this.directoryHandles.length;
  }

  async loadWaveformsForClips(clips: AudioClip[]): Promise<{ waveforms: Map<string, WaveformData>; stats: LoadStats }> {
    if (this.directoryHandles.length === 0) {
      console.warn('No project folder selected');
      return { waveforms: new Map(), stats: this.loadStats };
    }

    if (!this.audioContext) {
      this.audioContext = new AudioContext();
    }

    // Reset stats
    this.loadStats = { loaded: 0, notFound: 0, decodeFailed: 0 };

    // Key waveforms by samplePath instead of clip ID (clip IDs are not globally unique)
    const waveforms = new Map<string, WaveformData>();

    for (const clip of clips) {
      try {
        // Skip if we already have this sample's waveform
        if (waveforms.has(clip.samplePath)) continue;

        const waveform = await this.loadWaveformForClip(clip);
        if (waveform) {
          waveforms.set(clip.samplePath, waveform);
        }
      } catch (err) {
        console.warn(`Failed to load waveform for clip ${clip.samplePath}:`, err);
      }
    }

    console.log(`Waveform loading complete: ${this.loadStats.loaded} loaded, ${this.loadStats.notFound} not found, ${this.loadStats.decodeFailed} decode failed`);
    return { waveforms, stats: this.loadStats };
  }

  private async loadWaveformForClip(clip: AudioClip): Promise<WaveformData | null> {
    const relativePath = clip.samplePath;
    if (!relativePath) return null;

    // Check cache first
    if (this.waveformCache.has(relativePath)) {
      this.loadStats.loaded++;
      return this.waveformCache.get(relativePath)!;
    }

    // Try to find the file in all directories
    const file = await this.findFile(relativePath);
    if (!file) {
      this.loadStats.notFound++;
      // Only log unique missing paths (based on filename)
      const filename = relativePath.split('/').pop();
      console.warn(`Could not find audio file: ${filename} (from ${relativePath})`);
      return null;
    }

    // Decode audio and generate waveform
    const waveform = await this.generateWaveform(file);
    if (waveform) {
      this.loadStats.loaded++;
      this.waveformCache.set(relativePath, waveform);
    } else {
      this.loadStats.decodeFailed++;
    }

    return waveform;
  }

  private async findFile(relativePath: string): Promise<File | null> {
    if (this.directoryHandles.length === 0) return null;

    // Normalize the path (handle both forward and backslashes)
    const pathParts = relativePath.replace(/\\/g, '/').split('/').filter(p => p && p !== '..');
    const filename = pathParts[pathParts.length - 1];

    // Try each directory handle
    for (const dirHandle of this.directoryHandles) {
      try {
        // First, try to navigate through the directory structure
        let currentHandle: FileSystemDirectoryHandle | FileSystemFileHandle = dirHandle;

        for (let i = 0; i < pathParts.length; i++) {
          const part = pathParts[i];
          const isLast = i === pathParts.length - 1;

          if (isLast) {
            // Get the file
            const fileHandle = await (currentHandle as FileSystemDirectoryHandle).getFileHandle(part);
            return await fileHandle.getFile();
          } else {
            // Navigate to subdirectory
            currentHandle = await (currentHandle as FileSystemDirectoryHandle).getDirectoryHandle(part);
          }
        }
      } catch {
        // Path not found in this directory, try recursive search
        const found = await this.searchFile(dirHandle, filename);
        if (found) return found;
      }
    }

    return null;
  }

  private async searchFile(dir: FileSystemDirectoryHandle, filename: string): Promise<File | null> {
    try {
      for await (const entry of dir.values()) {
        if (entry.kind === 'file' && entry.name === filename) {
          return await (entry as FileSystemFileHandle).getFile();
        } else if (entry.kind === 'directory') {
          const found = await this.searchFile(entry as FileSystemDirectoryHandle, filename);
          if (found) return found;
        }
      }
    } catch {
      // Permission denied or other error
    }
    return null;
  }

  private async generateWaveform(file: File): Promise<WaveformData | null> {
    if (!this.audioContext) return null;

    try {
      const arrayBuffer = await file.arrayBuffer();
      let audioBuffer: AudioBuffer | ReturnType<typeof aiffToAudioBuffer>;
      const isAiff = file.name.toLowerCase().endsWith('.aif') || file.name.toLowerCase().endsWith('.aiff');

      try {
        // Try native decodeAudioData first (faster, but limited format support)
        audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
      } catch {
        // Fallback to custom AIFF decoder
        if (isAiff) {
          console.log(`Using AIFF decoder for ${file.name}`);
          const aiffData = await decodeAIFF(arrayBuffer);
          audioBuffer = aiffToAudioBuffer(aiffData);
        } else {
          throw new Error(`Cannot decode audio format for ${file.name}`);
        }
      }

      // Generate peaks - aim for ~500 points for visualization
      const numPeaks = 500;
      const peaks = this.calculatePeaks(audioBuffer, numPeaks);

      return {
        peaks,
        duration: audioBuffer.duration,
        sampleRate: audioBuffer.sampleRate,
      };
    } catch (err) {
      console.error(`Failed to decode audio file ${file.name}:`, err);
      return null;
    }
  }

  private calculatePeaks(audioBuffer: { getChannelData: (channel: number) => Float32Array; length: number }, numPeaks: number): { min: number; max: number }[] {
    const channelData = audioBuffer.getChannelData(0); // Use first channel
    const samplesPerPeak = Math.floor(channelData.length / numPeaks);
    const peaks: { min: number; max: number }[] = [];

    for (let i = 0; i < numPeaks; i++) {
      const start = i * samplesPerPeak;
      const end = Math.min(start + samplesPerPeak, channelData.length);

      let min = Infinity;
      let max = -Infinity;

      for (let j = start; j < end; j++) {
        const sample = channelData[j];
        if (sample < min) min = sample;
        if (sample > max) max = sample;
      }

      peaks.push({
        min: min === Infinity ? 0 : min,
        max: max === -Infinity ? 0 : max,
      });
    }

    return peaks;
  }

  hasFolder(): boolean {
    return this.directoryHandles.length > 0;
  }

  clearCache(): void {
    this.waveformCache.clear();
  }
}
