import { type AcademyCourse } from "../../academy/get-academy";
import { type BrandCourse } from "../contract";

/** A course as anyone sees it, without where it sits on the page. */
export const toBrandCourse = ({
  id,
  imageUrl,
  lessons,
  line,
  product,
  slug,
  title,
}: AcademyCourse): BrandCourse => ({ id, imageUrl, lessons, line, product, slug, title });
