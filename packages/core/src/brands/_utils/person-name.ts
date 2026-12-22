/** What a company reads someone as: an account just made with an emailed code has no name yet. */
export function getPersonName({ email, name }: { email: string; name: string }): string {
  return name.trim() || email;
}

/** The same for someone drawn beside their picture, whose email the reader doesn't get apart. */
export function toNamedPerson({
  email,
  image,
  name,
}: {
  email: string;
  image: string | null;
  name: string;
}): { image: string | null; name: string } {
  return { image, name: getPersonName({ email, name }) };
}
