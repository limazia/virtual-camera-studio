export const VIRTUAL_CAMERA_LABEL = 'Virtual Camera Studio (extension)';
export const MAX_CONSUMERS = 4;
export const MAX_DIMENSION = 16_384;

export interface OutputSettings {
  width: number;
  height: number;
  frameRate: number;
}

export const DEFAULT_OUTPUT: OutputSettings = { width: 1280, height: 720, frameRate: 30 };
