"use client";

import dynamic from "next/dynamic";

export const LazyPractice = dynamic(() => import("./practice").then((module) => module.Practice));
