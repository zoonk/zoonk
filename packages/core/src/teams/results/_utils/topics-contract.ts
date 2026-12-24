import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const teamStepSchema = z.enum(["nearly", "notYet", "yes"]);

/** What `TeamsTopics.topics` holds, by its kind. */
export const hardTopicsSchema = z.array(z.string());

export const knowsTopicsSchema = z.array(
  z.object({ step: teamStepSchema, trainingId: uuidSchema() }),
);

export const helpedTopicsSchema = z.object({ step: teamStepSchema });
