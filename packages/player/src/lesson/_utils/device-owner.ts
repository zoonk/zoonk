import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { type LessonViewer } from "../lesson-player-types";

/** Whose a visitor's work is until a session exists. */
const VISITOR = "visitor";

export function getDeviceOwner({ learnerId, madeGuest }: LessonViewer): string {
  return learnerId ?? madeGuest?.current ?? VISITOR;
}

/** Their work is the guest's from here on, so it follows them if they sign up, started or not. */
export function moveVisitorWork({
  guestId,
  lessonId,
  viewer: { learnerId, madeGuest },
}: {
  guestId: string;
  lessonId: string;
  viewer: LessonViewer;
}) {
  if (learnerId !== null || !madeGuest || madeGuest.current) {
    return;
  }

  madeGuest.current = guestId;

  for (const kind of ["lesson-unsent", "lesson-place"]) {
    const prefix = `${kind}:${VISITOR}:${lessonId}:`;

    for (const key of deviceStorage.keys(prefix)) {
      const value = deviceStorage.get(key);

      if (
        value &&
        deviceStorage.set(key.replace(prefix, `${kind}:${guestId}:${lessonId}:`), value)
      ) {
        deviceStorage.remove(key);
      }
    }
  }
}

/**
 * Whose work on this device the viewer goes on with. A visitor's belongs to the guest their first
 * action makes, never to an account signed in to later: that can be someone else's.
 */
export function getDeviceOwners(viewer: LessonViewer): string[] {
  return [getDeviceOwner(viewer), ...(viewer.isGuest ? [VISITOR] : []), ...(viewer.guestIds ?? [])];
}

/** Another tab can change who is signed in under this page, and its work never goes to their run. */
export function isViewersRun(
  viewer: LessonViewer,
  run: { isGuest?: boolean; learnerId: string },
): boolean {
  const learnerId = viewer.learnerId ?? viewer.madeGuest?.current;
  return learnerId ? learnerId === run.learnerId : run.isGuest !== false;
}
