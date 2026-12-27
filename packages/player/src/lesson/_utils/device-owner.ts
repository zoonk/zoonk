import { type LessonViewer } from "../lesson-player-types";

/** Whose a visitor's work is until a session exists. */
const VISITOR = "visitor";

export function getDeviceOwner({ learnerId }: LessonViewer): string {
  return learnerId ?? VISITOR;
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
  return viewer.learnerId === null ? run.isGuest !== false : viewer.learnerId === run.learnerId;
}
