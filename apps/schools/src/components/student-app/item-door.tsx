"use client";

import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { type PictureState } from "@zoonk/learn/_components/picture-card";
import { Door } from "../look/doors";
import { getItemPicture } from "./item-picture";
import { PathDots } from "./path-dots";
import { useOpenItem } from "./use-open-item";

/** One thing a student opens, by its picture and its name. */
export function ItemDoor({
  children,
  item,
  languages,
  state,
}: {
  /** One short thing more, such as its day. */
  children?: React.ReactNode;
  item: DayItem;
  languages: readonly string[];
  state?: PictureState;
}) {
  const { href, open } = useOpenItem(item);
  const way = href ? { href } : { onClick: open };

  return (
    <Door
      mark={item.path && <PathDots {...item.path} />}
      open={item.isOpen ? way : undefined}
      picture={getItemPicture({ item, languages })}
      state={state}
      title={item.title}
    >
      {children}
    </Door>
  );
}
