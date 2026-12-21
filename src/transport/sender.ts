import type { ConsumerEvent, ConsumerRequest, RequestedSize } from '../messaging/consumer-protocol';
import type { OutputSettings } from '../shared/constants';
import { negotiateOutput } from '../virtual-camera/negotiate';
import { candidateRoutes, fromCandidate } from './candidate';

const MAX_BITRATE = 12_000_000;

/** Engine end of the local WebRTC link. No ICE servers: only this computer is reachable. */
export class CameraSender {
  private readonly peer = new RTCPeerConnection();
  private readonly sender: RTCRtpSender;
  private queue = Promise.resolve();
  private closed = false;

  constructor(
    track: MediaStreamTrack,
    private output: OutputSettings,
    private size: RequestedSize,
    emit: (event: ConsumerEvent) => void,
    private readonly onFailure: () => void,
  ) {
    this.sender = this.peer.addTrack(track, new MediaStream([track]));
    this.peer.onicecandidate = ({ candidate }) => {
      if (candidate) emit({ type: 'candidate', candidate: fromCandidate(candidate) });
    };
    this.peer.onconnectionstatechange = () => {
      if (this.peer.connectionState === 'failed') onFailure();
    };
    this.enqueue(async () => {
      await this.peer.setLocalDescription();
      emit({ type: 'offer', sdp: this.peer.localDescription?.sdp ?? '', output: this.output });
    });
  }

  handle(request: ConsumerRequest): void {
    if (request.type === 'answer') {
      this.enqueue(async () => {
        await this.peer.setRemoteDescription({ type: 'answer', sdp: request.sdp });
        await this.applyParameters();
      });
    }
    if (request.type === 'candidate') {
      this.enqueue(async () => {
        for (const route of candidateRoutes(request.candidate)) {
          await this.peer.addIceCandidate(route);
        }
      });
    }
    if (request.type === 'resize') {
      this.size = request.size;
      this.enqueue(() => this.applyParameters());
    }
  }

  close(): void {
    this.closed = true;
    this.peer.close();
  }

  private async applyParameters(): Promise<void> {
    const parameters = this.sender.getParameters();
    const encoding = parameters.encodings[0];
    if (!encoding) return;
    const { scaleDownBy, frameRate } = negotiateOutput(this.output, this.size);
    encoding.scaleResolutionDownBy = scaleDownBy;
    encoding.maxFramerate = frameRate;
    encoding.maxBitrate = MAX_BITRATE;
    parameters.degradationPreference = 'maintain-resolution';
    await this.sender.setParameters(parameters);
  }

  private enqueue(step: () => Promise<void>): void {
    this.queue = this.queue
      .then(() => (this.closed ? undefined : step()))
      .catch(() => {
        if (!this.closed) this.onFailure();
      });
  }
}
