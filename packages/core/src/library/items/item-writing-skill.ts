import { type Skill } from "@zoonk/db";

export const ITEM_WRITING_SKILL = [
  "audience",
  "country",
  "description",
  "id",
  "language",
  "level",
  "name",
  "ownerId",
  "targetLanguage",
  "visibility",
] as const;

export type ItemWritingSkill = Pick<Skill, (typeof ITEM_WRITING_SKILL)[number]>;
