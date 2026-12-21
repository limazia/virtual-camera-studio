export type StudioErrorCode =
  | 'engine-unavailable'
  | 'too-many-consumers'
  | 'connection-failed'
  | 'permission-denied'
  | 'invalid-request'
  | 'capture-failed';

export class StudioError extends Error {
  override readonly name = 'StudioError';
  constructor(
    readonly code: StudioErrorCode,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}
