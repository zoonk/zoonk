import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { type WaitingThing } from "@/components/look/waiting-cards";
import { type SchoolLineKind } from "../waiting-order";

export type LeaderThing = WaitingThing & {
  /** What its button says when it's the first thing of the day. It opens the thing, and never answers it. */
  action: string;
  href: string;
  /** Somebody needs them, and not only a thing to do. */
  isNeeded: boolean;
  kind: SchoolLineKind;
};

export type Drawn = Omit<LeaderThing, "crest" | "key" | "kind" | "open">;

export function draw({
  isNeeded = false,
  picture,
  ...thing
}: Omit<Drawn, "isNeeded" | "picture"> & { isNeeded?: boolean; picture?: PictureKind }): Drawn {
  return { ...thing, isNeeded, picture: picture ? getKindPicture(picture) : null };
}
