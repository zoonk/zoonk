"use client";

import { createOnDemandMenu } from "../../components/on-demand-menu";

export const OwnMenu = createOnDemandMenu("own-menu", () =>
  import("./own-menu-open").then((mod) => mod.OwnMenuOpen),
);
