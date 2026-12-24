"use client";

import dynamic from "next/dynamic";

export const LazyOwnTest = dynamic(() => import("./own-test").then((module) => module.OwnTest));
