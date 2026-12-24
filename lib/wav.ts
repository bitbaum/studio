/** The bytes before the samples in a plain WAV. */
export const WAV_HEADER = 44;

/** Mono samples between -1 and 1 as a 16-bit PCM WAV, in the browser and on the server. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(WAV_HEADER + samples.length * 2);
  const out = new DataView(buffer);
  const word = (offset: number, text: string) =>
    [...text].forEach((c, i) => out.setUint8(offset + i, c.charCodeAt(0)));
  word(0, "RIFF");
  out.setUint32(4, buffer.byteLength - 8, true);
  word(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  word(36, "data");
  out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]!));
    out.setInt16(WAV_HEADER + i * 2, Math.round(value * 32767), true);
  }
  return buffer;
}
