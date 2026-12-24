import { SAMPLE_RATE, TAKE_MAX_MS } from "@/lib/tables/rules";
import { encodeWav } from "@/lib/wav";

/**
 * Whatever this phone records, as the one format the server cuts. Decoding in
 * a context at our rate also resamples; the channels become one.
 */
export async function toWav(file: Blob): Promise<Blob> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const sound = await context.decodeAudioData(await file.arrayBuffer());
  const length = Math.min(sound.length, (SAMPLE_RATE * TAKE_MAX_MS) / 1000);
  const mono = new Float32Array(length);
  for (let channel = 0; channel < sound.numberOfChannels; channel++) {
    const samples = sound.getChannelData(channel);
    for (let i = 0; i < length; i++) mono[i]! += samples[i]! / sound.numberOfChannels;
  }
  return new Blob([encodeWav(mono, SAMPLE_RATE)], { type: "audio/wav" });
}
