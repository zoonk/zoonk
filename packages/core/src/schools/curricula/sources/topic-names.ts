import { createHash } from "node:crypto";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type Curriculum, type CurriculumItem } from "../curriculum";

const KEY_LENGTH = 10;

/** A topic's short name and its picture. No name when only a picture was found for it. */
export const topicNamesSchema = z.record(z.string(), z.tuple([z.string().nullable(), z.string()]));
export type TopicNames = z.output<typeof topicNamesSchema>;

/** States copy each other's words, so a name belongs to the words and not to one state's item. @internal */
export function toTopicKey({ subjects, text }: Pick<CurriculumItem, "subjects" | "text">): string {
  const words = normalizeString(text).match(/[\p{L}\p{N}]+/gu) ?? [];

  return createHash("sha256")
    .update(`${subjects.join(",")}|${words.join(" ")}`)
    .digest("base64url")
    .slice(0, KEY_LENGTH);
}

export function addTopicNames({ framework, items }: Curriculum, names: TopicNames): Curriculum {
  return {
    framework,
    items: items.map((item) => {
      const found = item.teachable ? names[toTopicKey(item)] : undefined;
      return found ? { ...item, picture: found[1], shortTitle: item.shortTitle ?? found[0] } : item;
    }),
  };
}
