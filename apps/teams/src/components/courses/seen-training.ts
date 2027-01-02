import { type seeTraining } from "@zoonk/core/teams/trainings/see-training";
import { type z } from "zod";

export type SeenTraining = z.output<typeof seeTraining.output>;
export type SeenEdition = SeenTraining["editions"][number];
