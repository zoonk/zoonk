import { z } from "zod";

/** What a school's own paper is headed with: its name and mark, and the place whose words it's in. */
export const schoolMarkSchema = z.object({
  color: z.string().nullable(),
  crestUrl: z.string().nullable(),
  id: z.string(),
  name: z.string(),
  place: z.string(),
});
