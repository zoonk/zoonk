import { db } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAccountSession } from "../_test-utils/mock-session";
import { setNewsletter } from "../newsletter/set-newsletter";
import { updateStudyReminder } from "../reminders/update-study-reminder";
import { setMessageLanguage } from "./set-message-language";

function readRows(user: { email: string; id: string }) {
  return Promise.all([
    db.query.studyReminders.findFirst({ where: { userId: user.id } }),
    db.query.newsletterSubscribers.findFirst({ where: { email: user.email.toLowerCase() } }),
  ]);
}

describe(setMessageLanguage, () => {
  it("moves a learner's reminders and newsletter to the new language, and nobody else's", async () => {
    const [learner, other] = await Promise.all([userFixture(), userFixture()]);

    for (const user of [other, learner]) {
      mockAccountSession({ user });
      // oxlint-disable-next-line no-await-in-loop -- Each save belongs to the session mocked just before it.
      await updateStudyReminder({ emailOn: true, locale: "en", time: "21:15" });
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await setNewsletter({ locale: "en", subscribed: true });
    }

    await expect(setMessageLanguage({ locale: "pt" })).resolves.toStrictEqual({ status: "saved" });

    await expect(readRows(learner)).resolves.toMatchObject([
      { emailOn: true, locale: "pt", time: "21:15" },
      { locale: "pt", unsubscribedAt: null },
    ]);

    await expect(readRows(other)).resolves.toMatchObject([{ locale: "en" }, { locale: "en" }]);
  });
});
