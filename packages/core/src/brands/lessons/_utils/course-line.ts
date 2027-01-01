/** What someone has by the end of a course. One whose only words are its title has none. */
export function toCourseLine({
  description,
  title,
}: {
  description: string | null;
  title: string;
}): string | null {
  return description === title ? null : description;
}
