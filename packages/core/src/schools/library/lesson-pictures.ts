import "server-only";
import {
  getPrivateBlobPathname,
  getPrivateImageFolder,
  isFileInFolder,
  withFileUrls,
} from "@zoonk/utils/user-blobs";
import { type OwnFile } from "../../files/read-own-file";
import { servePrivateFile } from "../../files/serve-private-file";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { digestSecret } from "../access/seal";

const LESSON_PICTURES_PATH = "/api/lesson-pictures";

function signPicture(pathname: string): string {
  return digestSecret(`lesson-picture:${pathname}`);
}

function toPictureAddress(url: string): string {
  const pathname = getPrivateBlobPathname(url);

  if (!pathname) {
    return url;
  }

  const [, schoolId = "", name = ""] = pathname.split("/");
  return `${LESSON_PICTURES_PATH}/${signPicture(pathname)}/${schoolId}/${encodeURIComponent(name)}`;
}

/**
 * A school's own lesson keeps its pictures private, and a student's device or a class's board has no Zoonk
 * account to open them with. So whoever is shown the lesson is shown them at an address we signed.
 */
export function signLessonPictures(
  steps: PlayableLibraryLesson["steps"],
): PlayableLibraryLesson["steps"] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the addresses change.
  return withFileUrls(steps, toPictureAddress) as PlayableLibraryLesson["steps"];
}

/** One of those pictures, at an address we signed and at no other. */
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
  const folder = getPrivateImageFolder(schoolId);
  const pathname = `${folder}${name}`;

  return isFileInFolder({ folder, pathname }) && proof === signPicture(pathname)
    ? servePrivateFile({ ifNoneMatch, pathname })
    : { status: "notFound" };
}
