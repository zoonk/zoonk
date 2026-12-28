"use client";

import { createOnDemandMenu } from "../components/on-demand-menu";
import { type PersonMenuProps } from "./person-menu-open";

/** What a reader can do with somebody's page: send it, report it or block them. */
export const PersonMenu = createOnDemandMenu<PersonMenuProps>("person-menu", () =>
  import("./person-menu-open").then((mod) => mod.PersonMenuOpen),
);
