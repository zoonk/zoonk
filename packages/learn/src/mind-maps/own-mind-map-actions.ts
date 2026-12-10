import { type MindMapShare, type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";

/** What a learner's own map page asks the host for. Each answers null or false when it failed. */
export type OwnMindMapActions = {
  read: (id: string) => Promise<OwnMindMapView | null>;
  remove: (id: string) => Promise<boolean>;
  share: (id: string) => Promise<MindMapShare | null>;
  stopSharing: (id: string) => Promise<boolean>;
};

/** Addresses the page links to or copies; copied ones are whole URLs. */
export type OwnMindMapLinks = {
  list: string;
  publicPage: (slug: string) => string;
  publicUrl: (slug: string) => string;
  sharedUrl: (code: string) => string;
  signUp: string;
  upgrade: string;
};
