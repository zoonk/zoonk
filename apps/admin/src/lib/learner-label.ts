export function getLearnerLabel(user: {
  email: string;
  name: string | null;
  username: string | null;
}): string {
  return user.name || user.username || user.email;
}

export type NamedPerson = {
  email: string;
  isAnonymous?: boolean | null;
  name?: string | null;
  username?: string | null;
};

/** `unnamed` stands for an account without a name: its email, where the email isn't shown beside it. */
export function getPersonName(
  user: NamedPerson | null | undefined,
  { unnamed = "No name" }: { unnamed?: string } = {},
): string {
  if (!user) {
    return "Deleted user";
  }

  return user.isAnonymous ? "Guest" : user.name || user.username || unnamed;
}
