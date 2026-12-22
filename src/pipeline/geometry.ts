import type { Look } from '../shared/settings';

export interface Size {
  width: number;
  height: number;
}

/** The output as seen by the source, before it is rotated into place. */
export const rotatedBox = ({ width, height }: Size, rotation: Look['rotation']): Size =>
  rotation % 180 === 0 ? { width, height } : { width: height, height: width };

/** Cover fills the box and crops the excess. Contain shows everything and leaves bars. */
export function fitSize(source: Size, box: Size, fit: Look['fit']): Size {
  const pick = fit === 'cover' ? Math.max : Math.min;
  const scale = pick(box.width / source.width, box.height / source.height);
  return { width: source.width * scale, height: source.height * scale };
}

type View = Pick<Look, 'fit' | 'rotation' | 'mirror' | 'framing'>;

const sizeIn = (source: Size, box: Size, { fit, framing }: View): Size => {
  const { width, height } = fitSize(source, box, fit);
  return { width: (width * framing.zoom) / 100, height: (height * framing.zoom) / 100 };
};

/** Where the source goes, measured from the centre of the box and before it is turned. */
export function placeSource(source: Size, box: Size, view: View) {
  const size = sizeIn(source, box, view);
  return {
    ...size,
    x: -size.width / 2 + (0.5 - view.framing.x) * (size.width - box.width),
    y: -size.height / 2 + (0.5 - view.framing.y) * (size.height - box.height),
  };
}

/** Room to move the source along each of its own axes. Negative when it leaves bars. */
export function roomToMove(source: Size, output: Size, view: View): { x: number; y: number } {
  const box = rotatedBox(output, view.rotation);
  const size = sizeIn(source, box, view);
  const room = (excess: number) => (Math.abs(excess) < 1 ? 0 : excess);
  return { x: room(size.width - box.width), y: room(size.height - box.height) };
}

/** The framing after the picture is pushed by some output pixels, as the viewer sees it. */
export function pushSource(
  source: Size,
  output: Size,
  view: View,
  push: { x: number; y: number },
): Look['framing'] {
  const room = roomToMove(source, output, view);
  const turn = (-view.rotation * Math.PI) / 180;
  const across = view.mirror ? -push.x : push.x;
  const x = across * Math.cos(turn) - push.y * Math.sin(turn);
  const y = across * Math.sin(turn) + push.y * Math.cos(turn);
  const moved = (at: number, by: number, space: number) =>
    space === 0 ? at : Math.min(1, Math.max(0, at - by / space));
  return {
    ...view.framing,
    x: moved(view.framing.x, x, room.x),
    y: moved(view.framing.y, y, room.y),
  };
}
