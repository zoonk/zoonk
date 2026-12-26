import { sendLetter } from "./email-parts";
import { getRequestTranslation } from "./translations/get-translations";

/** In the inviter's language, since the person invited may have no account yet. */
export async function sendTeamInvitation({
  company,
  email,
  inviter,
  url,
}: {
  company: string;
  email: string;
  inviter: string;
  url: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await sendLetter({
    action: { label: t.teamInvitationAction, url },
    email,
    intro: t.teamInvitationIntro,
    note: t.teamInvitationExpiry,
    subject: t.teamInvitationSubject,
    values: { company, inviter },
  });
}
