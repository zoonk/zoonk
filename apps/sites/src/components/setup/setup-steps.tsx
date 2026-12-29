"use client";

import dynamic from "next/dynamic";

/*
 * What a company's page shows before it has an academy. A Client Component a server page draws comes
 * with every visit to that page, so these load only where they're drawn.
 */

export const IsThisYou = dynamic(() => import("./is-this-you").then((module) => module.IsThisYou));

export const WebsiteArriving = dynamic(() =>
  import("./website-arriving").then((module) => module.WebsiteArriving),
);
