"use client";

import {
  type MindMapShare,
  type OwnMindMapView,
  mindMapShareSchema,
  ownMindMapSchema,
} from "@zoonk/core/mind-maps/own-map-contract";
import { type OwnMindMapActions } from "@zoonk/learn/mind-maps/own-mind-map-actions";
import { getFromBrowser, sendFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { noteSettledAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { toWebOwnFileUrl } from "@zoonk/utils/user-blobs";

function mapPath(id: string) {
  return `/v1/mind-maps/${encodeURIComponent(id)}` as const;
}

/** The API names a private picture by its own file route, which an image can only read through main's. */
function withWebFiles(map: OwnMindMapView): OwnMindMapView {
  return {
    ...map,
    image: map.image && {
      ...map.image,
      thumbnailUrl: toWebOwnFileUrl(map.image.thumbnailUrl),
      url: toWebOwnFileUrl(map.image.url),
    },
  };
}

async function readOwnMindMap(id: string): Promise<OwnMindMapView | null> {
  const response = await getFromBrowser(mapPath(id));

  if (!response?.ok) {
    return null;
  }

  const read = ownMindMapSchema.safeParse(await response.json().catch(() => null)).data;

  // Asked only while the map is made, so a finished one changed what other pages show of it.
  if (read && read.status !== "reading" && read.status !== "drawing") {
    noteSettledAppWrite();
  }

  return read ? withWebFiles(read) : null;
}

async function shareOwnMindMap(id: string): Promise<MindMapShare | null> {
  const response = await sendFromBrowser({ method: "POST", path: `${mapPath(id)}/share` });

  if (!response?.ok) {
    return null;
  }

  return mindMapShareSchema.safeParse(await response.json().catch(() => null)).data ?? null;
}

async function send({ method, path }: { method: "DELETE"; path: `/v1/${string}` }) {
  const response = await sendFromBrowser({ method, path });
  return Boolean(response?.ok);
}

/** From the browser: the wait asks every few seconds, which a Server Action's queue would hold up. */
export const OWN_MIND_MAP_ACTIONS: OwnMindMapActions = {
  read: readOwnMindMap,
  remove: (id) => send({ method: "DELETE", path: mapPath(id) }),
  share: shareOwnMindMap,
  stopSharing: (id) => send({ method: "DELETE", path: `${mapPath(id)}/share` }),
};
