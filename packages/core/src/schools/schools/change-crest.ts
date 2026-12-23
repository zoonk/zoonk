import "server-only";
import { type UnusableMark, readMark } from "../../images/read-mark";
import { uploadImage } from "../../images/upload-image";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { changeSchoolCrest, getCrestFolder } from "./school-look";

/** Null goes back to the school's initials. Nothing is stored for someone who may not change it. */
export async function changeCrest({
  image,
  schoolId,
}: {
  image: Uint8Array | null;
  schoolId: string;
}): Promise<SchoolAnswer<unknown> | UnusableMark> {
  if (!image) {
    return changeSchool(changeSchoolCrest, { crestUrl: null, schoolId });
  }

  const allowed = await mayChangeSchool(changeSchoolCrest, { crestUrl: null, schoolId });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const read = await readMark(image);

  if ("status" in read) {
    return read;
  }

  const { data: crestUrl, error } = await uploadImage({
    fileName: `${getCrestFolder(schoolId)}crest.webp`,
    image: read,
  });

  if (error) {
    throw error;
  }

  return changeSchool(changeSchoolCrest, { crestUrl, schoolId });
}
