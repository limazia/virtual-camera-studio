import type { OutputSettings } from '../shared/constants';
import type { SourceRequest } from '../shared/source';
import { openDisplay, openWebcam } from './capture';
import { openImage, openVideo } from './file';
import type { SourceHandle } from './handle';

export async function openSource(
  request: SourceRequest,
  output: OutputSettings,
  signal: AbortSignal,
): Promise<SourceHandle> {
  switch (request.kind) {
    case 'webcam':
      return openWebcam(request.deviceId, output);
    case 'screen':
      return openDisplay('monitor', output);
    case 'window':
      return openDisplay('window', output);
    case 'video':
      return openVideo(request.file, signal);
    case 'image':
      return openImage(request.file);
    default:
      return { picture: request, close: () => {} };
  }
}
