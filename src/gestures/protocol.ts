export interface Hand {
  /** Name MediaPipe gives to the shape. */
  shape: string;
  score: number;
}

/** 255 where the person is. Rows from the top. */
export interface Mask {
  data: Uint8Array;
  width: number;
  height: number;
}

export interface Sighting {
  hands: Hand[];
  /** Null unless it was asked for. */
  mask: Mask | null;
}

/** The worker closes the frame. */
export interface RecogniserRequest {
  frame: VideoFrame;
  mask: boolean;
}

export type RecogniserAnswer =
  | { type: 'ready' }
  | { type: 'sighting'; sighting: Sighting }
  | { type: 'failed'; message: string };
