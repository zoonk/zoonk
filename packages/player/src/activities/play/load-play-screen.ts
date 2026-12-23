import { createOnDemand } from "@zoonk/ui/lib/on-demand";

export const playScreen = createOnDemand(() => import("./play-screen"));
