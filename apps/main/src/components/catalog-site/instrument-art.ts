import "server-only";
import { getArtSrc } from "@/lib/public/tones";
import { findInstrumentPicture } from "@zoonk/core/library/instruments/instrument-pictures";
import { instrumentIdSchema } from "@zoonk/core/library/instruments/play-contract";

/** Someone playing the instrument, else a note of music. Null for a course that teaches none. */
export function getInstrumentArt({ instrument }: { instrument: string | null }): string | null {
  if (!instrument) {
    return null;
  }

  const { data: id } = instrumentIdSchema.safeParse(instrument);
  return (id && findInstrumentPicture(id)?.url) ?? getArtSrc({ prop: "music" });
}
