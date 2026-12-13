import { z } from "zod";
import { storyBeatSchema } from "../sessions/completion-story-contract";

export const studiedDaySchema = z
  .object({ date: z.iso.date(), studied: z.boolean() })
  .meta({ id: "StudiedDay" });

export const activityWeekBeatSchema = storyBeatSchema.options[8].meta({ id: "ActivityWeekBeat" });
