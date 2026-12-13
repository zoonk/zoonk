"use client";

import dynamic from "next/dynamic";

// Next preloads a layout's not-found styles on every route under it, including the signed-in app.
export const NotFoundFrame = dynamic(() => import("./not-found-content"));
