import { type MicrosoftEntraIDProfile } from "better-auth/social-providers";
import { describe, expect, it } from "vitest";
import { requireCheckedEmail } from "./microsoft";

/** Only what's read here: Microsoft sends dozens more. */
function toProfile(profile: Partial<MicrosoftEntraIDProfile>): MicrosoftEntraIDProfile {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The rest isn't read.
  return profile as MicrosoftEntraIDProfile;
}

describe(requireCheckedEmail, () => {
  it("takes an address Microsoft checked", () => {
    const email = "grace@riverbend.example";

    expect(
      requireCheckedEmail(toProfile({ email, verified_primary_email: [email] })),
    ).toStrictEqual({});
  });

  it("refuses one that only an organization wrote", () => {
    const profiles = [
      toProfile({ email: "victim@example.com" }),
      toProfile({ email: "victim@example.com", verified_primary_email: ["other@example.com"] }),
      toProfile({ verified_primary_email: ["victim@example.com"] }),
    ];

    for (const profile of profiles) {
      expect(() => requireCheckedEmail(profile)).toThrow("hasn't checked");
    }
  });
});
