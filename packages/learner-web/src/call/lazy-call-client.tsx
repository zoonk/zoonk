"use client";

import dynamic from "next/dynamic";

export const LazyCallClient = dynamic(() => import("./call-client").then((mod) => mod.CallClient));
