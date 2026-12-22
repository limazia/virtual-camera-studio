import PipelineWorker from '../pipeline/pipeline.worker?worker';
import type {
  Picture,
  PipelineMessage,
  PipelineReport,
  PipelineState,
} from '../pipeline/worker-protocol';
import type { Gesture } from '../shared/gestures';

export class Pipeline {
  readonly previewTrack: MediaStreamTrack;
  readonly programTrack: MediaStreamTrack;
  private readonly worker = new PipelineWorker();

  constructor(state: PipelineState, onReport: (report: PipelineReport) => void) {
    const preview = new MediaStreamTrackGenerator({ kind: 'video' });
    const program = new MediaStreamTrackGenerator({ kind: 'video' });
    preview.contentHint = 'motion';
    program.contentHint = 'motion';
    this.previewTrack = preview;
    this.programTrack = program;
    this.worker.onmessage = ({ data }: MessageEvent<PipelineReport>) => onReport(data);
    this.post({ type: 'init', preview: preview.writable, program: program.writable, state }, [
      preview.writable,
      program.writable,
    ]);
  }

  update(state: PipelineState): void {
    this.post({ type: 'update', state });
  }

  show(picture: Picture): void {
    const transfer =
      picture.kind === 'frames'
        ? [picture.frames]
        : picture.kind === 'image'
          ? [picture.bitmap]
          : [];
    this.post({ type: 'picture', picture }, transfer);
  }

  loadOverlay(id: string, file: Blob): void {
    this.post({ type: 'overlay-file', id, file });
  }

  tryGesture(gesture: Gesture): void {
    this.post({ type: 'try-gesture', gesture });
  }

  private post(message: PipelineMessage, transfer: Transferable[] = []): void {
    this.worker.postMessage(message, transfer);
  }
}
