import "server-only";
import { isNameTooLong } from "@zoonk/auth/name-rules";
import { suggestCurrentUsername, updateCurrentUser } from "../../users/current-user";
import { getSession } from "../../users/get-session";
import { workInSchool } from "../access/work-in-school";
import { NAME_PARTS, getFullName } from "../day/shown-name";

type Invited = { personId: string; schoolId: string };

/** What a new account is called: what the school wrote of whom it invited, so nobody asks them again. */
export async function readInvitedName({
  personId,
  schoolId,
}: Invited): Promise<string | undefined> {
  const person = await workInSchool(schoolId, ({ db }) =>
    db.query.schoolPeople.findFirst({ ...NAME_PARTS, where: { id: personId } }),
  );

  const name = person && getFullName(person);
  return name && !isNameTooLong(name) ? name : undefined;
}

/** An account somebody made just now, on their way to join, has no name yet. */
export async function nameNewAccount(invited: Invited): Promise<void> {
  const session = await getSession();

  if (!session || session.user.name.trim()) {
    return;
  }

  const [name, username] = await Promise.all([readInvitedName(invited), suggestCurrentUsername()]);

  if (name && username) {
    await updateCurrentUser({ input: { name, username } });
  }
}
