import { type StudySessionBlock } from "@zoonk/db";
import { type z } from "zod";
import { type studyBlockSchema } from "../block-view-contract";
import { toBlockView } from "./block-view";

export type StudyBlockView = z.infer<typeof studyBlockSchema>;

export function toStudyBlockView(
  input: Omit<Parameters<typeof toBlockView>[0], "block"> & { block: StudySessionBlock },
): StudyBlockView {
  return { ...toBlockView(input), id: input.block.id };
}
