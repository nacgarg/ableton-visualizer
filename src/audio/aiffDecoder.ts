/**
 * Simple AIFF/AIFF-C decoder for browser use
 * Supports uncompressed PCM audio data
 */

interface AIFFData {
  sampleRate: number;
  channels: number;
  bitDepth: number;
  samples: Float32Array[];
  duration: number;
}

export async function decodeAIFF(arrayBuffer: ArrayBuffer): Promise<AIFFData> {
  const view = new DataView(arrayBuffer);
  let offset = 0;

  // Read FORM chunk
  const formId = readString(view, offset, 4);
  if (formId !== 'FORM') {
    throw new Error('Not a valid AIFF file: missing FORM header');
  }
  offset += 4;

  const formSize = view.getUint32(offset, false); // big-endian
  offset += 4;

  const formType = readString(view, offset, 4);
  if (formType !== 'AIFF' && formType !== 'AIFC') {
    throw new Error(`Not a valid AIFF file: expected AIFF or AIFC, got ${formType}`);
  }
  offset += 4;

  let channels = 0;
  let bitDepth = 0;
  let sampleRate = 0;
  let soundDataOffset = 0;
  let soundDataSize = 0;
  let compressionType = 'NONE';

  // Parse chunks
  const endOffset = 8 + formSize;
  while (offset < endOffset && offset < arrayBuffer.byteLength - 8) {
    const chunkId = readString(view, offset, 4);
    offset += 4;
    const chunkSize = view.getUint32(offset, false);
    offset += 4;

    if (chunkId === 'COMM') {
      channels = view.getInt16(offset, false);
      // sampleFrames at offset + 2 (4 bytes) - not needed, we calculate from SSND size
      bitDepth = view.getInt16(offset + 6, false);
      sampleRate = readExtended(view, offset + 8);

      // For AIFC, read compression type
      if (formType === 'AIFC' && chunkSize > 18) {
        compressionType = readString(view, offset + 18, 4);
      }
    } else if (chunkId === 'SSND') {
      const dataOffset = view.getUint32(offset, false);
      soundDataOffset = offset + 8 + dataOffset;
      soundDataSize = chunkSize - 8 - dataOffset;
    }

    // Move to next chunk (chunks are padded to even bytes)
    offset += chunkSize + (chunkSize % 2);
  }

  if (channels === 0 || sampleRate === 0) {
    throw new Error('Invalid AIFF: missing COMM chunk');
  }

  if (soundDataOffset === 0) {
    throw new Error('Invalid AIFF: missing SSND chunk');
  }

  // Check for supported compression
  if (compressionType !== 'NONE' && compressionType !== 'sowt' && compressionType !== 'SOWT') {
    throw new Error(`Unsupported AIFF compression: ${compressionType}`);
  }

  // Decode samples
  const bytesPerSample = Math.ceil(bitDepth / 8);
  const totalSamples = Math.floor(soundDataSize / (bytesPerSample * channels));
  const samples: Float32Array[] = [];

  for (let ch = 0; ch < channels; ch++) {
    samples.push(new Float32Array(totalSamples));
  }

  const isLittleEndian = compressionType === 'sowt' || compressionType === 'SOWT';

  let sampleOffset = soundDataOffset;
  for (let i = 0; i < totalSamples; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let value = 0;

      if (bitDepth === 8) {
        // 8-bit unsigned
        value = (view.getUint8(sampleOffset) - 128) / 128;
      } else if (bitDepth === 16) {
        value = view.getInt16(sampleOffset, isLittleEndian) / 32768;
      } else if (bitDepth === 24) {
        // 24-bit signed
        let sample: number;
        if (isLittleEndian) {
          sample = view.getUint8(sampleOffset) |
                   (view.getUint8(sampleOffset + 1) << 8) |
                   (view.getInt8(sampleOffset + 2) << 16);
        } else {
          sample = (view.getInt8(sampleOffset) << 16) |
                   (view.getUint8(sampleOffset + 1) << 8) |
                   view.getUint8(sampleOffset + 2);
        }
        value = sample / 8388608;
      } else if (bitDepth === 32) {
        value = view.getInt32(sampleOffset, isLittleEndian) / 2147483648;
      }

      samples[ch][i] = value;
      sampleOffset += bytesPerSample;
    }
  }

  return {
    sampleRate,
    channels,
    bitDepth,
    samples,
    duration: totalSamples / sampleRate,
  };
}

function readString(view: DataView, offset: number, length: number): string {
  let str = '';
  for (let i = 0; i < length; i++) {
    str += String.fromCharCode(view.getUint8(offset + i));
  }
  return str;
}

// Read 80-bit IEEE 754 extended precision float (used for sample rate in AIFF)
function readExtended(view: DataView, offset: number): number {
  const exponent = view.getUint16(offset, false);
  const mantissa = view.getUint32(offset + 2, false) * 4294967296 + view.getUint32(offset + 6, false);

  const sign = (exponent & 0x8000) ? -1 : 1;
  const exp = (exponent & 0x7FFF) - 16383;

  if (exp === -16383) {
    return 0;
  }

  return sign * Math.pow(2, exp) * (mantissa / Math.pow(2, 63));
}

/**
 * Convert decoded AIFF data to an AudioBuffer-like object
 */
export function aiffToAudioBuffer(aiff: AIFFData): {
  sampleRate: number;
  duration: number;
  numberOfChannels: number;
  length: number;
  getChannelData: (channel: number) => Float32Array;
} {
  return {
    sampleRate: aiff.sampleRate,
    duration: aiff.duration,
    numberOfChannels: aiff.channels,
    length: aiff.samples[0]?.length || 0,
    getChannelData: (channel: number) => aiff.samples[channel] || new Float32Array(0),
  };
}
