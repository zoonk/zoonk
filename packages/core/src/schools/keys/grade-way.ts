import { findPlace } from "../places/find-place";
import { type Grade } from "../places/place-schema";
import { type SchoolSettings } from "../schools/school-settings";

/** After their number in the class, a child taps their pictures. An older one types their card's code. */
export const SIGN_IN_WAYS = ["card", "pictures"] as const;
export type SignInWay = (typeof SIGN_IN_WAYS)[number];

/** Children younger than this get pictures, until the school says otherwise. */
const TYPES_FROM_AGE = 12;

type SchoolPlace = { place: string; settings: SchoolSettings };

export function listSchoolGrades({ place, settings }: SchoolPlace): Grade[] {
  return findPlace({ changes: settings.place, code: place }).stages.flatMap(({ grades }) => grades);
}

/** The last grade that taps pictures. Null when every grade types. */
export function getLastPictureGrade(school: SchoolPlace): string | null {
  const { picturesUpTo } = school.settings;

  return picturesUpTo === undefined
    ? (listSchoolGrades(school).findLast(({ age }) => age < TYPES_FROM_AGE)?.key ?? null)
    : picturesUpTo;
}

export function getSignInWay({
  gradeKey,
  school,
}: {
  gradeKey: string;
  school: SchoolPlace;
}): SignInWay {
  const keys = listSchoolGrades(school).map(({ key }) => key);
  const last = getLastPictureGrade(school);

  // A grade the place no longer has is kept on the way anyone can use.
  return last !== null && keys.indexOf(gradeKey) <= keys.indexOf(last) ? "pictures" : "card";
}
