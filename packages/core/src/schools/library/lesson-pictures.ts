import "server-only";
import {
  getPrivateAudioFolder,
  getPrivateBlobPathname,
  getPrivateImageFolder,
  isFileInFolder,
  withFileUrls,
} from "@zoonk/utils/user-blobs";
import { type OwnFile } from "../../files/read-own-file";
import { readPrivateFile } from "../../files/read-private-file";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { isSignedPicture, signPicture } from "./picture-proof";

const LESSON_PICTURES_PATH = "/api/lesson-pictures";

function toPictureAddress(url: string): string {
  const pathname = getPrivateBlobPathname(url);

  if (!pathname) {
    return url;
  }

  const [, schoolId = "", name = ""] = pathname.split("/");
  return `${LESSON_PICTURES_PATH}/${signPicture(pathname)}/${schoolId}/${encodeURIComponent(name)}`;
}

/**
 * A school's own lesson keeps its pictures and its voice private, and a student's device or a class's board has no Zoonk
 * account to open them with. So whoever is shown the lesson is shown them at an address we signed.
 */
export function signLessonPictures(
  steps: PlayableLibraryLesson["steps"],
): PlayableLibraryLesson["steps"] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the addresses change.
  return withFileUrls(steps, toPictureAddress) as PlayableLibraryLesson["steps"];
}

/** One of those pictures or clips, at an address we signed and while it lasts. */
export async function readLessonPicture({
  ifNoneMatch,
  name,
  proof,
  schoolId,
}: {
  ifNoneMatch: string | null;
  name: string;
  proof: string;
  schoolId: string;
}): Promise<OwnFile> {
  const pathname = [getPrivateImageFolder(schoolId), getPrivateAudioFolder(schoolId)]
    .filter((folder) => isFileInFolder({ folder, pathname: `${folder}${name}` }))
    .map((folder) => `${folder}${name}`)
    .find((file) => isSignedPicture({ pathname: file, proof }));

  return pathname ? readPrivateFile({ file: pathname, ifNoneMatch }) : { status: "notFound" };
}
