import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { type WaitingThing } from "@/components/look/waiting-cards";
import { type FacePerson } from "@zoonk/learn/_components/person-face";
import { type SchoolLineKind } from "../waiting-order";

export type LeaderThing = WaitingThing & {
  /** What its button says when it's the first thing of the day. It opens the thing, and never answers it. */
  action: string;
  href: string;
  /** Somebody needs them, and not only a thing to do. */
  isNeeded: boolean;
  kind: SchoolLineKind;
  /** Whom it's about, drawn in the picture's place. */
  person?: FacePerson;
};

export type Drawn = Omit<LeaderThing, "art" | "crest" | "key" | "kind" | "open">;

export function draw({
  isNeeded = false,
  picture,
  ...thing
}: Omit<Drawn, "isNeeded" | "picture"> & { isNeeded?: boolean; picture?: PictureKind }): Drawn {
  return { ...thing, isNeeded, picture: picture ? getKindPicture(picture) : null };
}
