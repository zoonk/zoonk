import { type FaceLook } from "../look/face/face-look";
import { PICKED_FACES } from "../look/face/picked-faces";

export type SceneFace = { look: FaceLook; name: string };

/** The color the made-up company chose. */
export const FINCH_GROUND = { company: "#1f6b52" } as const;

/** People of the made-up company in every picture, each with the face they picked there. */
export const FINCH_TEAM = {
  carla: { look: PICKED_FACES.willow, name: "Carla Mendes" },
  daniel: { look: PICKED_FACES.pebble, name: "Daniel Cho" },
  elena: { look: PICKED_FACES.reed, name: "Elena Petrova" },
  hugo: { look: PICKED_FACES.acorn, name: "Hugo Silva" },
  leo: { look: PICKED_FACES.clover, name: "Leo Martins" },
  maya: { look: PICKED_FACES.fern, name: "Maya Torres" },
  nina: { look: PICKED_FACES.brook, name: "Nina Park" },
  ruth: { look: PICKED_FACES.maple, name: "Ruth Adler" },
} as const satisfies Readonly<Record<string, SceneFace>>;
