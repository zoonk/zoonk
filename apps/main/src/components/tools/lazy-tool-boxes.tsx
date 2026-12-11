"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { type AskBox as AskBoxComponent } from "./ask-box";
import {
  type MapMaker as MapMakerComponent,
  type MapRetry as MapRetryComponent,
} from "./map-maker";

const importMaker = createSharedImport<{
  MapMaker: typeof MapMakerComponent;
  MapRetry: typeof MapRetryComponent;
}>();

const importAsk = createSharedImport<{ AskBox: typeof AskBoxComponent }>();

/**
 * A free tool's box loads only on a page that shows it, so the feature pages that share the tools'
 * route never download it; it still renders on the server, so the box is there from the first frame.
 */
export const MapMaker = dynamic(() =>
  importMaker(() => import("./map-maker")).then((mod) => mod.MapMaker),
);

export const MapRetry = dynamic(() =>
  importMaker(() => import("./map-maker")).then((mod) => mod.MapRetry),
);

export const AskBox = dynamic(() => importAsk(() => import("./ask-box")).then((mod) => mod.AskBox));
