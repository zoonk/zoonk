"use client";

import dynamic from "next/dynamic";

// Demo screens don't load the public site's styles; only a missing screen draws its frame.
export const NotFoundFrame = dynamic(() => import("./not-found-content"));
