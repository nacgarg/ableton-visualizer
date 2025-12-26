import pako from 'pako';
import type {
  ALSProject,
  Track,
  MidiTrack,
  AudioTrack,
  GroupTrack,
  ReturnTrack,
  MidiClip,
  MidiNote,
  AudioClip,
} from '../types/als';

export class ALSParser {
  async parse(file: File): Promise<ALSProject> {
    // Read file as ArrayBuffer
    const buffer = await file.arrayBuffer();

    // Decompress gzip
    const xmlString = this.decompress(buffer);

    // Parse XML
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');

    // Check for parse errors
    const parseError = doc.querySelector('parsererror');
    if (parseError) {
      throw new Error('Failed to parse XML: ' + parseError.textContent);
    }

    // Extract project data
    return this.extractProject(doc);
  }

  private decompress(buffer: ArrayBuffer): string {
    const compressed = new Uint8Array(buffer);
    const decompressed = pako.inflate(compressed, { to: 'string' });
    return decompressed;
  }

  private extractProject(doc: Document): ALSProject {
    const ableton = doc.querySelector('Ableton');
    const liveSet = doc.querySelector('LiveSet');

    // Debug: check if basic elements are found
    console.log('=== Parser Debug ===');
    console.log('Ableton element found:', !!ableton);
    console.log('LiveSet element found:', !!liveSet);

    // Debug: count all MidiClips in document
    const allClips = doc.querySelectorAll('MidiClip');
    const allNotes = doc.querySelectorAll('MidiNoteEvent');
    console.log('Total MidiClip elements in doc:', allClips.length);
    console.log('Total MidiNoteEvent elements in doc:', allNotes.length);

    if (!ableton || !liveSet) {
      throw new Error('Invalid ALS file: missing Ableton or LiveSet element');
    }

    // Extract version info
    const version = {
      major: parseInt(ableton.getAttribute('MajorVersion') || '5'),
      minor: ableton.getAttribute('MinorVersion') || '',
      creator: ableton.getAttribute('Creator') || 'Unknown',
    };

    // Extract tempo from MainTrack
    const tempo = this.extractTempo(liveSet);

    // Extract all tracks
    const tracks = this.extractTracks(liveSet);

    // Calculate total duration
    const duration = this.calculateDuration(tracks);

    return {
      version,
      tempo,
      timeSignature: { numerator: 4, denominator: 4 },
      tracks,
      duration,
    };
  }

  private extractTempo(liveSet: Element): number {
    // Primary location: MainTrack > DeviceChain > Mixer > Tempo > Manual
    const mainTrack = liveSet.querySelector('MainTrack');
    if (mainTrack) {
      const tempoManual = mainTrack.querySelector('DeviceChain Mixer Tempo Manual');
      if (tempoManual) {
        const value = parseFloat(tempoManual.getAttribute('Value') || '120');
        if (value > 20 && value < 999) {
          console.log('Found tempo from MainTrack Mixer:', value);
          return value;
        }
      }
    }

    // Fallback: try to find tempo in automation envelopes
    if (mainTrack) {
      const envelopes = mainTrack.querySelectorAll('AutomationEnvelope');
      for (const env of envelopes) {
        const floatEvent = env.querySelector('Events > FloatEvent');
        if (floatEvent) {
          const time = parseFloat(floatEvent.getAttribute('Time') || '0');
          // Tempo automation usually has a very negative start time
          if (time < -1000000) {
            const value = parseFloat(floatEvent.getAttribute('Value') || '120');
            if (value > 20 && value < 999) {
              console.log('Found tempo from automation:', value);
              return value;
            }
          }
        }
      }
    }

    // Fallback: try MasterTrack tempo
    const masterTrack = liveSet.querySelector('MasterTrack');
    if (masterTrack) {
      const tempoManual = masterTrack.querySelector('DeviceChain Mixer Tempo Manual');
      if (tempoManual) {
        const value = parseFloat(tempoManual.getAttribute('Value') || '120');
        if (value > 20 && value < 999) {
          console.log('Found tempo from MasterTrack Mixer:', value);
          return value;
        }
      }
    }

    console.log('Using default tempo: 120');
    return 120; // Default BPM
  }

  private extractTracks(liveSet: Element): Track[] {
    const tracks: Track[] = [];
    const tracksElement = liveSet.querySelector('Tracks');

    console.log('Tracks element found:', !!tracksElement);
    if (!tracksElement) return tracks;

    console.log('Number of children in Tracks:', tracksElement.children.length);

    let index = 0;
    for (const trackEl of Array.from(tracksElement.children)) {
      const trackType = trackEl.tagName;
      console.log(`Track ${index}: ${trackType}`);

      switch (trackType) {
        case 'MidiTrack':
          tracks.push(this.parseMidiTrack(trackEl, index++));
          break;
        case 'AudioTrack':
          tracks.push(this.parseAudioTrack(trackEl, index++));
          break;
        case 'GroupTrack':
          tracks.push(this.parseGroupTrack(trackEl, index++));
          break;
        case 'ReturnTrack':
          tracks.push(this.parseReturnTrack(trackEl, index++));
          break;
      }
    }

    return tracks;
  }

  private parseMidiTrack(el: Element, _index: number): MidiTrack {
    const id = parseInt(el.getAttribute('Id') || '0');
    const name =
      el.querySelector('Name > EffectiveName')?.getAttribute('Value') ||
      `MIDI Track ${id}`;
    const color = parseInt(
      el.querySelector('Color')?.getAttribute('Value') || '-1'
    );
    const isMuted =
      el.querySelector('Mixer > Speaker > Manual')?.getAttribute('Value') !==
      'true';
    const groupId = parseInt(
      el.querySelector('TrackGroupId')?.getAttribute('Value') || '-1'
    );

    // Extract clips from ArrangerAutomation
    const clips = this.extractMidiClips(el);

    return {
      id,
      type: 'midi',
      name,
      color,
      isMuted,
      groupId,
      clips,
    };
  }

  private parseAudioTrack(el: Element, _index: number): AudioTrack {
    const id = parseInt(el.getAttribute('Id') || '0');
    const name =
      el.querySelector('Name > EffectiveName')?.getAttribute('Value') ||
      `Audio Track ${id}`;
    const color = parseInt(
      el.querySelector('Color')?.getAttribute('Value') || '-1'
    );
    const isMuted =
      el.querySelector('Mixer > Speaker > Manual')?.getAttribute('Value') !==
      'true';
    const groupId = parseInt(
      el.querySelector('TrackGroupId')?.getAttribute('Value') || '-1'
    );

    // Extract audio clips
    const clips = this.extractAudioClips(el);

    return {
      id,
      type: 'audio',
      name,
      color,
      isMuted,
      groupId,
      clips,
    };
  }

  private parseGroupTrack(el: Element, _index: number): GroupTrack {
    const id = parseInt(el.getAttribute('Id') || '0');
    const name =
      el.querySelector('Name > EffectiveName')?.getAttribute('Value') ||
      `Group ${id}`;
    const color = parseInt(
      el.querySelector('Color')?.getAttribute('Value') || '-1'
    );
    const groupId = parseInt(
      el.querySelector('TrackGroupId')?.getAttribute('Value') || '-1'
    );

    return {
      id,
      type: 'group',
      name,
      color,
      isMuted: false,
      groupId,
    };
  }

  private parseReturnTrack(el: Element, _index: number): ReturnTrack {
    const id = parseInt(el.getAttribute('Id') || '0');
    const name =
      el.querySelector('Name > EffectiveName')?.getAttribute('Value') ||
      `Return ${id}`;
    const color = parseInt(
      el.querySelector('Color')?.getAttribute('Value') || '-1'
    );

    return {
      id,
      type: 'return',
      name,
      color,
      isMuted: false,
      groupId: -1,
    };
  }

  private extractMidiClips(trackEl: Element): MidiClip[] {
    const clips: MidiClip[] = [];

    // Try multiple selector strategies
    let clipEvents = trackEl.querySelectorAll(
      'MainSequencer > ClipTimeable ArrangerAutomation > Events > MidiClip'
    );

    // Fallback: try without the direct child combinators
    if (clipEvents.length === 0) {
      clipEvents = trackEl.querySelectorAll('ClipTimeable ArrangerAutomation Events MidiClip');
    }

    // Fallback: just find all MidiClip elements
    if (clipEvents.length === 0) {
      clipEvents = trackEl.querySelectorAll('MidiClip');
    }

    console.log(`Found ${clipEvents.length} MidiClip elements in track`);

    for (const clipEl of clipEvents) {
      const clip = this.parseMidiClip(clipEl);
      console.log(`Clip ${clip.id}: disabled=${clip.isDisabled}, notes=${clip.notes.length}`);
      if (!clip.isDisabled && clip.notes.length > 0) {
        clips.push(clip);
      }
    }

    return clips;
  }

  private parseMidiClip(clipEl: Element): MidiClip {
    const clipTime = parseFloat(clipEl.getAttribute('Time') || '0');
    const currentStart = parseFloat(
      clipEl.querySelector('CurrentStart')?.getAttribute('Value') || String(clipTime)
    );
    const currentEnd = parseFloat(
      clipEl.querySelector('CurrentEnd')?.getAttribute('Value') ||
        String(clipTime + 4)
    );

    const isLooped =
      clipEl.querySelector('Loop > LoopOn')?.getAttribute('Value') === 'true';
    const loopStart = parseFloat(
      clipEl.querySelector('Loop > LoopStart')?.getAttribute('Value') || '0'
    );
    const loopEnd = parseFloat(
      clipEl.querySelector('Loop > LoopEnd')?.getAttribute('Value') ||
        String(currentEnd - currentStart)
    );
    // StartRelative: offset into the loop content where playback begins
    // When > 0, the beginning of the clip content is cut off
    const startRelative = parseFloat(
      clipEl.querySelector('Loop > StartRelative')?.getAttribute('Value') || '0'
    );

    const isDisabled =
      clipEl.querySelector('Disabled')?.getAttribute('Value') === 'true';

    // Extract notes
    const notes = this.extractNotes(
      clipEl,
      clipTime,
      isLooped,
      loopStart,
      loopEnd,
      currentEnd - currentStart,
      startRelative
    );

    return {
      id: parseInt(clipEl.getAttribute('Id') || '0'),
      name: clipEl.querySelector('Name')?.getAttribute('Value') || '',
      startTime: currentStart,
      endTime: currentEnd,
      duration: currentEnd - currentStart,
      isDisabled,
      isLooped,
      loopStart,
      loopEnd,
      notes,
      color: parseInt(clipEl.querySelector('Color')?.getAttribute('Value') || '-1'),
    };
  }

  private extractNotes(
    clipEl: Element,
    clipTime: number,
    isLooped: boolean,
    loopStart: number,
    loopEnd: number,
    clipDuration: number,
    startRelative: number = 0
  ): MidiNote[] {
    const notes: MidiNote[] = [];

    // Try to find KeyTracks with various selectors
    let keyTracks = clipEl.querySelectorAll('Notes > KeyTracks > KeyTrack');
    if (keyTracks.length === 0) {
      keyTracks = clipEl.querySelectorAll('KeyTracks > KeyTrack');
    }
    if (keyTracks.length === 0) {
      keyTracks = clipEl.querySelectorAll('KeyTrack');
    }

    console.log(`  KeyTracks found: ${keyTracks.length}`);

    for (const keyTrack of keyTracks) {
      const pitch = parseInt(
        keyTrack.querySelector('MidiKey')?.getAttribute('Value') || '60'
      );

      // Try to find MidiNoteEvents with various selectors
      let noteEvents = keyTrack.querySelectorAll('Notes > MidiNoteEvent');
      if (noteEvents.length === 0) {
        noteEvents = keyTrack.querySelectorAll('MidiNoteEvent');
      }

      for (const noteEl of noteEvents) {
        const noteTime = parseFloat(noteEl.getAttribute('Time') || '0');
        const duration = parseFloat(noteEl.getAttribute('Duration') || '0');
        const velocity = parseInt(noteEl.getAttribute('Velocity') || '100');
        const noteId = parseInt(noteEl.getAttribute('NoteId') || '0');

        if (isLooped && loopEnd > loopStart) {
          // Handle looped clips - generate notes for each loop iteration
          // startRelative indicates where in the loop content the clip starts playing
          const loopLength = loopEnd - loopStart;

          // Note position relative to loop start
          const noteInLoop = noteTime - loopStart;

          // Only process notes that are within the loop region
          if (noteInLoop >= 0 && noteInLoop < loopLength) {
            // Calculate how many full loop iterations we need
            const iterations = Math.ceil((clipDuration + startRelative) / loopLength);

            for (let i = 0; i < iterations; i++) {
              // Where this note falls in the "virtual" timeline (if we played from loopStart)
              const virtualTime = i * loopLength + noteInLoop;

              // Adjust for startRelative - the clip starts at startRelative into the content
              const timeInClip = virtualTime - startRelative;

              // Only include if the note falls within the clip's visible duration
              if (timeInClip >= 0 && timeInClip < clipDuration) {
                const absoluteTime = clipTime + timeInClip;

                notes.push({
                  id: noteId + i * 100000, // Unique ID per iteration
                  pitch,
                  startTime: absoluteTime,
                  duration: Math.min(duration, clipTime + clipDuration - absoluteTime),
                  velocity,
                });
              }
            }
          }
        } else {
          // Non-looped clip with potential startRelative offset
          // startRelative cuts off the beginning of the content
          const timeInClip = noteTime - loopStart - startRelative;

          if (timeInClip >= 0 && timeInClip < clipDuration) {
            const absoluteTime = clipTime + timeInClip;
            notes.push({
              id: noteId,
              pitch,
              startTime: absoluteTime,
              duration: Math.min(duration, clipTime + clipDuration - absoluteTime),
              velocity,
            });
          }
        }
      }
    }

    return notes.sort((a, b) => a.startTime - b.startTime);
  }

  private extractAudioClips(trackEl: Element): AudioClip[] {
    const clips: AudioClip[] = [];

    // Use ArrangerAutomation as the authoritative source for arrangement clips
    // TakeLanes contains alternate takes which don't reflect the actual arrangement
    const arrangerEvents = trackEl.querySelector('MainSequencer ArrangerAutomation Events');

    if (arrangerEvents) {
      const clipEvents = arrangerEvents.querySelectorAll('AudioClip');
      for (const clipEl of clipEvents) {
        const clip = this.parseAudioClip(clipEl);
        if (!clip.isDisabled) {
          clips.push(clip);
        }
      }
    } else {
      // Fallback: try to find AudioClips directly (older format or different structure)
      const clipEvents = trackEl.querySelectorAll('MainSequencer AudioClip');
      for (const clipEl of clipEvents) {
        const clip = this.parseAudioClip(clipEl);
        if (!clip.isDisabled) {
          clips.push(clip);
        }
      }
    }

    return clips;
  }

  private parseAudioClip(clipEl: Element): AudioClip {
    const currentStart = parseFloat(
      clipEl.querySelector('CurrentStart')?.getAttribute('Value') || '0'
    );
    const currentEnd = parseFloat(
      clipEl.querySelector('CurrentEnd')?.getAttribute('Value') || '0'
    );

    const isDisabled =
      clipEl.querySelector('Disabled')?.getAttribute('Value') === 'true';

    // Extract sample reference
    const fileRef = clipEl.querySelector('SampleRef > FileRef');
    const samplePath =
      fileRef?.querySelector('RelativePath')?.getAttribute('Value') ||
      fileRef?.querySelector('Path')?.getAttribute('Value') ||
      '';

    const sampleRate = parseInt(
      clipEl.querySelector('SampleRef > DefaultSampleRate')?.getAttribute('Value') ||
        '44100'
    );
    const sampleDuration = parseInt(
      clipEl.querySelector('SampleRef > DefaultDuration')?.getAttribute('Value') ||
        '0'
    );

    // Loop/warp settings
    const loopStart = parseFloat(
      clipEl.querySelector('Loop > LoopStart')?.getAttribute('Value') || '0'
    );
    const loopEnd = parseFloat(
      clipEl.querySelector('Loop > LoopEnd')?.getAttribute('Value') ||
        clipEl.querySelector('Loop > OutMarker')?.getAttribute('Value') ||
        String(currentEnd - currentStart)
    );
    // HiddenLoopStart/End represent the full sample range in the beat grid
    const hiddenLoopStart = parseFloat(
      clipEl.querySelector('Loop > HiddenLoopStart')?.getAttribute('Value') || '0'
    );
    const hiddenLoopEnd = parseFloat(
      clipEl.querySelector('Loop > HiddenLoopEnd')?.getAttribute('Value') ||
        String(loopEnd)
    );
    const isWarped =
      clipEl.querySelector('IsWarped')?.getAttribute('Value') === 'true';
    const isLooped =
      clipEl.querySelector('Loop > LoopOn')?.getAttribute('Value') === 'true';
    // StartRelative: offset into the loop where playback begins
    // When > 0, playback starts that many beats into the loop region
    const startRelative = parseFloat(
      clipEl.querySelector('Loop > StartRelative')?.getAttribute('Value') || '0'
    );

    return {
      id: parseInt(clipEl.getAttribute('Id') || '0'),
      name:
        clipEl.querySelector('Name')?.getAttribute('Value') ||
        samplePath.split('/').pop() ||
        'Audio',
      startTime: currentStart,
      endTime: currentEnd,
      duration: currentEnd - currentStart,
      isDisabled,
      samplePath,
      sampleRate,
      sampleDuration,
      color: parseInt(clipEl.querySelector('Color')?.getAttribute('Value') || '-1'),
      loopStart,
      loopEnd,
      hiddenLoopStart,
      hiddenLoopEnd,
      isWarped,
      isLooped,
      startRelative,
    };
  }

  private calculateDuration(tracks: Track[]): number {
    let maxEnd = 0;

    for (const track of tracks) {
      if (track.type === 'midi') {
        for (const clip of track.clips) {
          // Check clip end time
          if (clip.endTime > maxEnd) {
            maxEnd = clip.endTime;
          }
          // Check last note end time
          for (const note of clip.notes) {
            const noteEnd = note.startTime + note.duration;
            if (noteEnd > maxEnd) {
              maxEnd = noteEnd;
            }
          }
        }
      } else if (track.type === 'audio') {
        for (const clip of track.clips) {
          if (clip.endTime > maxEnd) {
            maxEnd = clip.endTime;
          }
        }
      }
    }

    // Add some padding
    return maxEnd + 4;
  }
}
