import { createOnDemand } from "@zoonk/ui/lib/on-demand";

export const simulationView = createOnDemand(() => import("./simulation-step"));
