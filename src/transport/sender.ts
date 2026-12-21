import type { ConsumerEvent, ConsumerRequest, RequestedSize } from '../messaging/consumer-protocol';
import type { OutputSettings } from '../shared/constants';
import { negotiateOutput } from '../virtual-camera/negotiate';
import { candidateRoutes, fromCandidate, withoutCandidates } from './candidate';

const MAX_BITRATE = 12_000_000;
const RESTARTS = 3;
const RESTART_WAIT_MS = 4000;

/** Engine end of the local WebRTC link. No ICE servers: only this computer is reachable. */
export class CameraSender {
  private readonly peer = new RTCPeerConnection();
  private readonly sender: RTCRtpSender;
  private queue = Promise.resolve();
  private readonly track: MediaStreamTrack;
  private closed = false;
  private connected = false;
  private restartsLeft = RESTARTS;
  private restartTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    source: MediaStreamTrack,
    private output: OutputSettings,
    private size: RequestedSize,
    private readonly emit: (event: ConsumerEvent) => void,
    private readonly onFailure: () => void,
  ) {
    // A clone gives each consumer its own track id, as reopening a real camera does.
    this.track = source.clone();
    this.sender = this.peer.addTrack(this.track, new MediaStream([this.track]));
    this.peer.onicecandidate = ({ candidate }) => {
      if (candidate) emit({ type: 'candidate', candidate: fromCandidate(candidate) });
    };
    this.peer.onconnectionstatechange = () => {
      const { connectionState } = this.peer;
      if (connectionState === 'connected') {
        this.connected = true;
        this.restartsLeft = RESTARTS;
        clearTimeout(this.restartTimer);
        this.restartTimer = undefined;
      }
      if (connectionState !== 'failed') return;
      if (!this.connected) onFailure();
      else if (this.restartTimer === undefined) this.restart();
    };
    this.offer();
  }

  setOutput(output: OutputSettings): void {
    this.output = output;
    this.emit({ type: 'output', output });
    this.enqueue(() => this.applyParameters());
  }

  handle(request: ConsumerRequest): void {
    if (request.type === 'answer') {
      this.enqueue(async () => {
        await this.peer.setRemoteDescription({
          type: 'answer',
          sdp: withoutCandidates(request.sdp),
        });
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
    clearTimeout(this.restartTimer);
    this.peer.close();
    this.track.stop();
  }

  private offer(): void {
    this.enqueue(async () => {
      // The page still owes an answer. A second offer would make that answer stale.
      if (this.peer.signalingState === 'have-local-offer') return;
      await this.peer.setLocalDescription();
      this.emit({
        type: 'offer',
        sdp: this.peer.localDescription?.sdp ?? '',
        output: this.output,
      });
    });
  }

  /** Finds a new route after sleep or a network change, so the page keeps its track. */
  private restart(): void {
    if (this.restartsLeft === 0) {
      this.onFailure();
      return;
    }
    this.restartsLeft--;
    this.peer.restartIce();
    this.offer();
    this.restartTimer = setTimeout(() => this.restart(), RESTART_WAIT_MS);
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
