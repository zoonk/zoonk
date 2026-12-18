import { createOnDemand } from "@zoonk/ui/lib/on-demand";

/** A checkpoint's questions come first, so its result's code loads after the page and is in before they end. */
export const checkpointResult = createOnDemand(() => import("./checkpoint-result-view"));
