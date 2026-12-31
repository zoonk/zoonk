type Box = { end: number; start: number; type: string };

/** A box says its size and its type, and one past 4 GB says its size again after them. */
const BOX = { header: 8, longHeader: 16, longSize: 1, type: 4 };

/** Where each header keeps what's read here, when its times take 4 bytes and when they take 8. */
const MOVIE = { long: { perSecond: 20 }, short: { perSecond: 12 } };
const TRACK = { long: { id: 20, played: 28 }, short: { id: 12, played: 20 } };

function readBox(file: Buffer, { end, start }: Omit<Box, "type">): Box | null {
  if (start + BOX.header > end) {
    return null;
  }

  const size = file.readUInt32BE(start);
  const isLong = size === BOX.longSize;
  const length = isLong ? Number(file.readBigUInt64BE(start + BOX.header)) : size || end - start;

  return length < BOX.header
    ? null
    : {
        end: Math.min(end, start + length),
        start: start + (isLong ? BOX.longHeader : BOX.header),
        type: file.toString("latin1", start + BOX.type, start + BOX.header),
      };
}

/** The boxes of an MP4, inside another or at the top of the file. */
function listBoxes(file: Buffer, { end, start }: Omit<Box, "type">): Box[] {
  const boxes: Box[] = [];
  let box = readBox(file, { end, start });

  while (box) {
    boxes.push(box);
    box = readBox(file, { end, start: box.end });
  }

  return boxes;
}

const isLongForm = (file: Buffer, { start }: Box) => file.readUInt8(start) === 1;

function readTrack(file: Buffer, box: Box) {
  const isLong = isLongForm(file, box);
  const at = isLong ? TRACK.long : TRACK.short;

  return {
    id: file.readUInt32BE(box.start + at.id),
    played: isLong
      ? Number(file.readBigUInt64BE(box.start + at.played))
      : file.readUInt32BE(box.start + at.played),
  };
}

function readPerSecond(file: Buffer, box: Box): number {
  const at = isLongForm(file, box) ? MOVIE.long : MOVIE.short;
  return file.readUInt32BE(box.start + at.perSecond);
}

/**
 * How long an MP4 says a track plays. One cut without being encoded again keeps the frames that were
 * cut, and says to skip them. Null when the file doesn't say.
 */
export function readPlayedSeconds(bytes: Uint8Array, trackId: number): number | null {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const inside = (box: Omit<Box, "type">, type: string) =>
    listBoxes(file, box).filter((found) => found.type === type);

  const [movie] = inside({ end: file.length, start: 0 }, "moov");
  const [header] = movie ? inside(movie, "mvhd") : [];

  const track = (movie ? inside(movie, "trak") : [])
    .flatMap((box) => inside(box, "tkhd"))
    .map((box) => readTrack(file, box))
    .find(({ id }) => id === trackId);

  const perSecond = header ? readPerSecond(file, header) : 0;
  return track && track.played > 0 && perSecond > 0 ? track.played / perSecond : null;
}
