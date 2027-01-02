import "server-only";
import { type UnusablePicture, readMark } from "../../brands/logo/read-mark";
import { uploadImage } from "../../images/upload-image";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { changeSchoolCrest, signCrest } from "./school-look";

/** Null goes back to the school's initials. Nothing is stored for someone who may not change it. */
export async function changeCrest({
  image,
  schoolId,
}: {
  image: Uint8Array | null;
  schoolId: string;
}): Promise<SchoolAnswer<unknown> | UnusablePicture> {
  if (!image) {
    return changeSchool(changeSchoolCrest, { crest: null, schoolId });
  }

  const allowed = await mayChangeSchool(changeSchoolCrest, { crest: null, schoolId });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const read = await readMark(image);

  if ("status" in read) {
    return read;
  }

  const { data: url, error } = await uploadImage({
    fileName: `schools/${schoolId}/crest/crest.webp`,
    image: read,
  });

  if (error) {
    throw error;
  }

  const crest = { proof: signCrest({ crestUrl: url, schoolId }), url };
  return changeSchool(changeSchoolCrest, { crest, schoolId });
}
