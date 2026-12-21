export type StudioErrorCode =
  | 'engine-unavailable'
  | 'too-many-consumers'
  | 'connection-failed'
  | 'permission-denied'
  | 'invalid-request'
  | 'capture-failed'
  | 'device-missing'
  | 'device-busy'
  | 'source-ended'
  | 'cancelled'
  | 'screen-blocked'
  | 'webcam-blocked'
  | 'unsupported-file';

export class StudioError extends Error {
  override readonly name = 'StudioError';
  constructor(
    readonly code: StudioErrorCode,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}
