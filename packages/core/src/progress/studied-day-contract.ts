import { z } from "zod";
import { weekBeatSchema } from "../sessions/completion-story-contract";

export const studiedDaySchema = z
  .object({ date: z.iso.date(), studied: z.boolean() })
  .meta({ id: "StudiedDay" });

export const activityWeekBeatSchema = weekBeatSchema.meta({ id: "ActivityWeekBeat" });
