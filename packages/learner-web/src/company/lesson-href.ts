/** `home` is where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
export function getLessonHref({
  courseSlug,
  home,
  place,
}: {
  courseSlug: string;
  home: string;
  place: number;
}): string {
  const first = `${home}/lessons/${courseSlug}`;
  return place > 1 ? `${first}/${place}` : first;
}

/** What a card opens: a lesson at once, or the list of a few that go in order. */
export function getCourseHref({
  course: { lessons, slug },
  home,
}: {
  course: { lessons: readonly unknown[]; slug: string };
  home: string;
}): string {
  return lessons.length > 1
    ? `${home}/courses/${slug}`
    : getLessonHref({ courseSlug: slug, home, place: 1 });
}
