import { z } from '../messaging/zod';

export const GESTURES = ['peace', 'thumbs-up', 'open-hand'] as const;
export type Gesture = (typeof GESTURES)[number];
/** `clear` ends every running effect. */
export const EFFECTS = ['none', 'flash', 'aura', 'clear'] as const;
export type Effect = (typeof EFFECTS)[number];
export const SOUNDS = ['none', 'shutter', 'energy', 'teleport'] as const;
export type Sound = (typeof SOUNDS)[number];

const reactionSchema = z.object({
  enabled: z.boolean(),
  effect: z.enum(EFFECTS),
  sound: z.enum(SOUNDS),
});

export const gestureSettingsSchema = z.object({
  enabled: z.boolean(),
  /** Of the sounds, as a percentage. */
  volume: z.number().int().min(0).max(100),
  reactions: z.record(z.enum(GESTURES), reactionSchema),
});
export type GestureSettings = z.infer<typeof gestureSettingsSchema>;

/** Off until asked for: recognition costs processing in every frame. */
export const DEFAULT_GESTURES: GestureSettings = {
  enabled: false,
  volume: 80,
  reactions: {
    peace: { enabled: true, effect: 'flash', sound: 'shutter' },
    'thumbs-up': { enabled: true, effect: 'aura', sound: 'energy' },
    'open-hand': { enabled: true, effect: 'clear', sound: 'teleport' },
  },
};

/** Sources that can show the user. A shared screen could show anybody's hands. */
export const GESTURE_KINDS: readonly string[] = ['webcam', 'video'];

export type GestureStatus = 'off' | 'loading' | 'ready' | 'failed';
