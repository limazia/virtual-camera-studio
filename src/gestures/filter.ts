import { GESTURES, type Gesture } from '../shared/gestures';

export interface Signal {
  gesture: Gesture;
  /** 0 to 1. */
  confidence: number;
}

const CONFIDENCE = 0.6;
/** Once seen, a gesture stays until its confidence is this much below the threshold. */
const LEAVING_MARGIN = 0.1;
/** Long enough that a hand passing by does nothing. */
const HOLD_MS = 400;
/** Bad frames that do not count as letting go. */
const FORGIVEN_MS = 150;
/**
 * Without any answer for this long, nobody knows whether the gesture was held.
 * Slow computers often take more than half a second between answers.
 */
const UNSEEN_MS = 1000;
const COOLDOWN_MS = 1000;

interface Held {
  since: number;
  seen: number;
  fired: boolean;
}

/** Decides when what the model sees becomes a gesture. Each one fires once until let go. */
export class GestureFilter {
  private readonly held = new Map<Gesture, Held>();
  private readonly firedAt = new Map<Gesture, number>();
  private updated = Number.NEGATIVE_INFINITY;

  update(signals: readonly Signal[], nowMs: number): Gesture[] {
    if (nowMs - this.updated > UNSEEN_MS) {
      for (const [gesture, { fired }] of this.held) if (!fired) this.held.delete(gesture);
    }
    this.updated = nowMs;
    return GESTURES.filter((gesture) => {
      // The best hand speaks for the gesture, so two hands cannot fire it twice.
      const confidence = Math.max(
        0,
        ...signals.filter((signal) => signal.gesture === gesture).map((s) => s.confidence),
      );
      return this.step(gesture, confidence, nowMs);
    });
  }

  private step(gesture: Gesture, confidence: number, nowMs: number): boolean {
    let held = this.held.get(gesture);
    if (!held) {
      if (confidence < CONFIDENCE) return false;
      held = { since: nowMs, seen: nowMs, fired: false };
      this.held.set(gesture, held);
    } else if (confidence >= CONFIDENCE - LEAVING_MARGIN) held.seen = nowMs;
    else if (nowMs - held.seen > FORGIVEN_MS) {
      this.held.delete(gesture);
      return false;
    }
    const rested = nowMs - (this.firedAt.get(gesture) ?? Number.NEGATIVE_INFINITY) >= COOLDOWN_MS;
    if (held.fired || confidence < CONFIDENCE || nowMs - held.since < HOLD_MS || !rested) {
      return false;
    }
    held.fired = true;
    this.firedAt.set(gesture, nowMs);
    return true;
  }
}
