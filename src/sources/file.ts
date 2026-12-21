import type { Playback, PlaybackAction } from '../messaging/studio-protocol';
import { StudioError } from '../shared/errors';
import { framesOf, type SourceHandle } from './handle';

/** Enough for a sharp 1080p output, even after cropping. */
const MAX_IMAGE_SIDE = 4096;

export async function openImage(file: File): Promise<SourceHandle> {
  try {
    let bitmap = await createImageBitmap(file);
    const scale = MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height);
    if (scale < 1) {
      const large = bitmap;
      bitmap = await createImageBitmap(large, {
        resizeWidth: Math.max(1, Math.round(large.width * scale)),
        resizeHeight: Math.max(1, Math.round(large.height * scale)),
        resizeQuality: 'high',
      });
      large.close();
    }
    // The pipeline owns the bitmap from here.
    return { picture: { kind: 'image', bitmap }, close: () => {} };
  } catch (cause) {
    throw new StudioError('unsupported-file', { cause });
  }
}

export async function openVideo(file: File, signal: AbortSignal): Promise<SourceHandle> {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  const close = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  };
  try {
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.src = url;
    await video.play();
    if (video.videoWidth === 0) throw new Error('No picture in this file');
    signal.throwIfAborted();
    const track = (video as CapturableVideo).captureStream().getVideoTracks()[0];
    if (!track) throw new Error('No video track');
    const player = {
      get state(): Playback {
        return { playing: !video.paused, loop: video.loop };
      },
      control: (action: PlaybackAction) => {
        if (action === 'pause') video.pause();
        if (action === 'loop-on' || action === 'loop-off') video.loop = action === 'loop-on';
        if (action === 'restart') video.currentTime = 0;
        if (action === 'play' || action === 'restart') void video.play().catch(() => {});
        player.onChange();
      },
      onChange: () => {},
    };
    for (const event of ['play', 'pause', 'ended']) {
      video.addEventListener(event, () => player.onChange());
    }
    return {
      picture: framesOf(track),
      player,
      close: () => {
        track.stop();
        close();
      },
    };
  } catch (cause) {
    close();
    throw new StudioError('unsupported-file', { cause });
  }
}

/** Shipped by Chrome; not part of TypeScript's DOM library. */
interface CapturableVideo extends HTMLVideoElement {
  captureStream(): MediaStream;
}
