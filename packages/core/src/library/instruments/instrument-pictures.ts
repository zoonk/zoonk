import { type InstrumentId } from "./play-contract";

/** Drawn by hand in `pictures/`, and served by Main as WebP with no background, for light and dark. */
export type InstrumentPicture = { height: number; prompt: string; url: string; width: number };

function picture(name: string, prompt: string): InstrumentPicture {
  return { height: 800, prompt, url: `/instruments/${name}.webp`, width: 1200 };
}

const bow = picture("bow", "A hand holding a bow at its frog, the fingers curved over the stick");
const sax = picture("sax", "Someone playing a saxophone, seen from the side");

const pictures: Partial<Record<InstrumentId, InstrumentPicture>> = {
  altoSax: sax,
  cello: bow,
  clarinet: picture("clarinet", "Someone playing a clarinet, seen from the side"),
  doubleBass: bow,
  flute: picture("flute", "Someone playing a flute, seen from the front"),
  guitar: picture("guitar", "Someone sitting and playing a guitar that rests on one leg"),
  piano: picture("piano", "A hand with curved fingers on piano keys"),
  tenorSax: sax,
  trumpet: picture("trumpet", "Someone playing a trumpet, seen from the side"),
  ukulele: picture("ukulele", "Someone sitting and playing a ukulele"),
  viola: bow,
  violin: bow,
  voice: picture("voice", "Someone standing tall and singing, one hand low on the belly"),
};

/** How an instrument is held. Only drawings people named at first glance ship; the others keep words alone. */
export function findInstrumentPicture(id: InstrumentId): InstrumentPicture | null {
  return pictures[id] ?? null;
}
