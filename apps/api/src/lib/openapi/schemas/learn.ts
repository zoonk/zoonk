import { learnViewSchema } from "@zoonk/core/view-models/learn/learn-contract";
import { goalDayResponseShape } from "./today";

export const learnResponseSchema = learnViewSchema
  .extend(goalDayResponseShape)
  .meta({ id: "Learn" });
