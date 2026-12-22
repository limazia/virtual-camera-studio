import { fileStore } from './files';

/**
 * Pictures used as overlays, so they survive a restart. The interface writes them. The engine
 * reads them and deletes the ones no overlay uses.
 */
const files = fileStore<Blob>('overlays');

export const putOverlayFile = files.put;
export const readOverlayFile = files.read;
export const deleteOverlayFile = files.delete;
/** Deletes files left behind by overlays that were never saved. */
export const keepOverlayFiles = files.keep;
