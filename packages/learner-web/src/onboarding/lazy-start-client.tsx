"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import dynamic from "next/dynamic";
import { type StartClient } from "./start-client";

const importStart = createSharedImport<{ StartClient: typeof StartClient }>();
const importStartOnRead = createSharedImport<{ StartClient: typeof StartClient }>();

/** Loads only when shown, so a learner with a goal never downloads it; it still renders on the server. */
export const LazyStartClient = dynamic(() =>
  importStart(() => import("./start-client")).then((mod) => mod.StartClient),
);

/**
 * For a page that opens on a read draft: its screens come with the page (the server preloads
 * them), so it hydrates without waiting for them.
 */
export const LazyStartClientOnRead = dynamic(() =>
  importStartOnRead(() => import("./after-send-start-client")).then((mod) => mod.StartClient),
);
