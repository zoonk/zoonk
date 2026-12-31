import { type AcademyCourse } from "../../academy/get-academy";
import { type BrandCourse } from "../contract";

/** A course of the company's page as anyone sees it. */
export const toBrandCourse = ({
  id,
  imageUrl,
  kind,
  lessons,
  line,
  product,
  slug,
  title,
  topicId,
}: AcademyCourse): BrandCourse => ({
  byZoonk: false,
  id,
  imageUrl,
  isHowTo: kind === "howTo",
  lessonCount: lessons.length,
  lessons,
  line,
  product,
  slug,
  title,
  topicId,
});
