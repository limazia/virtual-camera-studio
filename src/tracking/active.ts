import type { TrackingAdapter } from './contract';

/** Return an adapter here to add tracking. Nothing else in the pipeline has to change. */
// biome-ignore lint/suspicious/noExplicitAny: the pipeline never looks inside a result.
export const createTracker = (): TrackingAdapter<any> | null => null;
