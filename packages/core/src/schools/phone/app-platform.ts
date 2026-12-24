import { z } from "zod";

/** Which of our apps somebody wrote from, so whoever answers knows what they had in front of them. */
export const appPlatformSchema = z.enum(["android", "ios"]).meta({ id: "AppPlatform" });
