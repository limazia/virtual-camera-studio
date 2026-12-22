import { fileStore } from './files';

/** The picture used last as a source. Only one is kept, so it cannot pile up. */
const files = fileStore<File>('sources');
const KEY = 'image';

export const MAX_SAVED_IMAGE_BYTES = 25 * 1024 * 1024;

export const putSourceImage = (file: File) => files.put(KEY, file);
export const readSourceImage = () => files.read(KEY);
export const deleteSourceImage = () => files.delete(KEY);
