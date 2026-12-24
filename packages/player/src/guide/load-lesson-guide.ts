import { createOnDemand } from "@zoonk/ui/lib/on-demand";

export const lessonGuide = createOnDemand(() => import("./lesson-guide"));
