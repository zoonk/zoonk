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
  const owner = getDeviceOwner(viewer);
  return viewer.isGuest ? [owner, VISITOR] : [owner];
}

/**
 * Another tab can sign in to another account under this page. A guest's sign-in takes their work
 * with it; an account's work never goes to someone else's run.
 */
export function isViewersRun(viewer: LessonViewer, run: { learnerId: string }): boolean {
  return viewer.learnerId === null || viewer.isGuest || viewer.learnerId === run.learnerId;
}
