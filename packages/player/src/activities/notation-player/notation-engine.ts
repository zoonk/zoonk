import { createOnDemand } from "@zoonk/ui/lib/on-demand";

export const notationEngine = createOnDemand(() => import("abcjs"));
