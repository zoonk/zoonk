import { z } from "zod";
import { WAYS_TAUGHT } from "../../../requirements/course-hours";

export const wayTaughtSchema = z.enum(WAYS_TAUGHT);
