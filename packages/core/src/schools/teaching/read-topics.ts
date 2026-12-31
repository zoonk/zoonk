import "server-only";
import { nameItems } from "../library/name-items";
import { listTrackItems } from "../library/teaching-tracks";
import { type TeachingTrack } from "./list-teaching";

/** What each class's curriculum asks, in the order of the classes, and what stands for everything they planned. */
export async function readTopics(tracks: readonly TeachingTrack[]) {
  const [items, names] = await Promise.all([
    Promise.all(tracks.map((track) => listTrackItems(track))),
    nameItems(
      tracks.flatMap(({ planned }) =>
        planned.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
      ),
    ),
  ]);

  return { items, names };
}
