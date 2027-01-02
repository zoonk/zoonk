import "server-only";
import { type Inviter } from "@zoonk/auth/school-emails";
import { type Invited } from "./make-invitations";
import { getInvitationUrl, sendInvitations } from "./send-invitations";

/** What a school's own paper needs: their name, the code, and what a camera reads. */
export type InvitedLeader = Pick<Invited, "code" | "name"> & {
  scans: string;
  school: {
    color: string | null;
    crestUrl: string | null;
    id: string;
    name: string;
    place: string;
  };
  /** `failed`: the email didn't go, so there's still the code. */
  sent: "emailed" | "failed" | "toPrint";
  until: string;
};

function toSent(mail: { unsent: string[] } | null): InvitedLeader["sent"] {
  if (!mail) {
    return "toPrint";
  }

  return mail.unsent.length > 0 ? "failed" : "emailed";
}

export type MadeLeader = { invitation: Invited; language: string; school: InvitedLeader["school"] };

/** Emails whoever runs a place their invitation, or answers with what's printed when there's no address. */
export async function sendLeader({
  app,
  by,
  email,
  made: { invitation, language, school },
}: {
  /** The address of the schools app. */
  app: string;
  by: Inviter;
  email: string | null;
  made: MadeLeader;
}): Promise<InvitedLeader> {
  const { code, link, name, personId, until } = invitation;

  const mail = email
    ? await sendInvitations({
        app,
        by,
        emails: new Map([[personId, email]]),
        invited: [invitation],
        language,
        school: school.name,
        schoolId: school.id,
      })
    : null;

  return {
    code,
    name,
    scans: getInvitationUrl({ app, language, link }),
    school: {
      color: school.color,
      crestUrl: school.crestUrl,
      id: school.id,
      name: school.name,
      place: school.place,
    },
    sent: toSent(mail),
    until,
  };
}
