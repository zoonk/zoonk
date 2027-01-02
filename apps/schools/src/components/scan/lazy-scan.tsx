"use client";

import dynamic from "next/dynamic";

export const LazyScan = dynamic(() => import("./scan-screen").then((module) => module.ScanScreen), {
  ssr: false,
});
