"use client";

import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { type PictureState } from "@zoonk/learn/_components/picture-card";
import { Door } from "../look/doors";
import { type PictureKind, getKindPicture } from "../look/kind-stickers";
import { getItemPicture } from "./item-picture";
import { useOpenItem } from "./use-open-item";

/** One thing a student opens, by its picture and its name. */
export function ItemDoor({
  children,
  item,
  languages,
  picture,
  state,
}: {
  /** One short thing more, such as its day. */
  children?: React.ReactNode;
  item: DayItem;
  languages: readonly string[];
  /** In place of its own, such as an envelope for words from their teacher. */
  picture?: PictureKind;
  state?: PictureState;
}) {
  const { href, open } = useOpenItem(item);
  const way = href ? { href } : { onClick: open };

  return (
    <Door
      open={item.isOpen ? way : undefined}
      picture={picture ? getKindPicture(picture) : getItemPicture({ item, languages })}
      state={state}
      title={item.title}
    >
      {children}
    </Door>
  );
}
