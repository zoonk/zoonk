import "server-only";
import { prisma } from "@zoonk/db";

/** A question with its picture, for `toItemImage`. */
export const withItemImage = prisma.orm.public.Item.fragment((items) =>
  items.include("mediaAsset", (asset) => asset.select("height", "url", "width")),
);

/** A question with the set it belongs to, for `toItemSetView`: `set.items` counts its questions. */
export const withItemSet = prisma.orm.public.Item.fragment((items) =>
  items.include("set", (set) =>
    set
      .include("items", (questions) => questions.count())
      .include("mediaAsset", (asset) => asset.select("durationMs", "url")),
  ),
);
