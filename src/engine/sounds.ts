import type { Sound } from '../shared/gestures';

/** Heard by the user only: the camera carries no audio. */
export function playSound(sound: Sound, volume: number): void {
  if (sound === 'none' || volume === 0) return;
  const audio = new Audio(`/sounds/${sound}.wav`);
  audio.volume = volume / 100;
  void audio.play().catch((error) => console.warn('Sound not played', error));
}
