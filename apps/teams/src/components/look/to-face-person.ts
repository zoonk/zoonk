import { type DrawnFace, type PersonLook } from "@zoonk/core/teams/people/person-look-contract";
import { type FacePerson } from "@zoonk/learn/_components/person-face";

/** Where a drawn face is served (`app/api/faces`). */
export function getFaceAddress(face: DrawnFace): string {
  return `/api/faces/${face}`;
}

/** Somebody a read lists, as `PersonFace` and `FaceStack` take them: the face they picked, or their photo. */
export function toFacePerson({
  id,
  look: { drawnFace, photo },
  name,
}: {
  id: string;
  look: PersonLook;
  name: string;
}): FacePerson {
  return { id, image: drawnFace ? getFaceAddress(drawnFace) : photo, name };
}
