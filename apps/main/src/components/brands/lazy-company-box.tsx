"use client";

import dynamic from "next/dynamic";

/**
 * Loaded only on a company's page, so a brand Zoonk wrote about, on the same route, never downloads
 * it; it still renders on the server, so the box is there from the first frame.
 */
export const CompanyBox = dynamic(() => import("./company-box").then((mod) => mod.CompanyBox));
