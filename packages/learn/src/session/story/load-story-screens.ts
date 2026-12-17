import { createOnDemand } from "@zoonk/ui/lib/on-demand";

/** A story's screens show only once a task is over, so its page loads them after it opens. */
export const storyScreens = createOnDemand(() => import("./story-screens"));
