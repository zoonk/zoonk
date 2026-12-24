import { type MicrosoftEntraIDProfile } from "better-auth/social-providers";

const { MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET } = process.env;

/** Read where the login page is drawn, so its button is there only when it works. */
export const hasMicrosoft = Boolean(MICROSOFT_CLIENT_ID && MICROSOFT_CLIENT_SECRET);

/**
 * Whoever runs a Microsoft organization writes its people's addresses, and can write anybody's. Only one
 * Microsoft itself checked is taken as theirs: an account made with someone else's would be waiting for them
 * the day they sign in another way. The app's registration asks for these claims.
 */
export function requireCheckedEmail(profile: MicrosoftEntraIDProfile): Record<string, never> {
  const { email } = profile;

  const checked = [
    ...(profile.verified_primary_email ?? []),
    ...(profile.verified_secondary_email ?? []),
  ];

  if (!email || !checked.includes(email)) {
    throw new Error("Microsoft hasn't checked that this address is theirs.");
  }

  return {};
}

/** A school's or a workplace's account, and a person's own. */
export const microsoftProvider =
  MICROSOFT_CLIENT_ID && MICROSOFT_CLIENT_SECRET
    ? {
        microsoft: {
          clientId: MICROSOFT_CLIENT_ID,
          clientSecret: MICROSOFT_CLIENT_SECRET,
          disableProfilePhoto: true,
          mapProfileToUser: requireCheckedEmail,
          prompt: "select_account",
          tenantId: "common",
        } as const,
      }
    : {};
