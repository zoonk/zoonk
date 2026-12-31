"use client";

import { createOnDemandMenu } from "@zoonk/learner-web/components/on-demand-menu";
import { type ProfileMenuProps } from "./profile-menu-open";

/** What else there is to do with the page: send it to someone, or open it on the company's own site. */
export const ProfileMenu = createOnDemandMenu<ProfileMenuProps>("profile-menu", () =>
  import("./profile-menu-open").then(({ ProfileMenuOpen }) => ProfileMenuOpen),
);
