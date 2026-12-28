"use client";

import { createOnDemandMenu } from "../../components/on-demand-menu";
import { type OwnMenuProps } from "./own-menu-open";

export const OwnMenu = createOnDemandMenu<OwnMenuProps>("own-menu", () =>
  import("./own-menu-open").then((mod) => mod.OwnMenuOpen),
);
