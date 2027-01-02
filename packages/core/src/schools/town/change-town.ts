import "server-only";
import {
  sendSchoolLetIn,
  sendSchoolSaidYes,
  sendSchoolTownAsk,
  sendSchoolTownEnded,
} from "@zoonk/auth/school-emails";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getSchoolTag } from "../access/school-tags";
import { readAccount } from "../access/signed-in-adult";
import { findDeciders } from "../roles/find-deciders";
import { type HelperAddress } from "../safety/helper-address";
import { addTownSchools } from "./add-schools";
import { answerTown } from "./answer-town";
import { readListedName, readPlaceName } from "./around-town";
import { endTownSchool, leaveTown } from "./leave-town";
import { letSchoolIn } from "./let-school-in";

/** The other side reads its own pages from here on: who may see what there may have changed too. */
function clearOther(schoolId: string): void {
  revalidateCacheTags([
    getSchoolTag({ area: "roles", schoolId }),
    getSchoolTag({ area: "schools", schoolId }),
  ]);
}

/** The change is saved, and its page says so whether or not the email goes. */
async function tell(
  schoolId: string,
  send: (address: HelperAddress) => Promise<void>,
): Promise<void> {
  const { error } = await safeAsync(async () => {
    const deciders = await findDeciders(schoolId);
    await Promise.all(deciders.map((address) => send(address)));
  });

  if (error) {
    reportFailure("A school or its town wasn't told", { error, key: "schoolTown" });
  }
}

const toUrl = (path: string) => new URL(path, getBaseUrl()).toString();

/** What a town's own page needs back, and never the id of a school that isn't its. */
type Added = { added: number; asked: number };

/** Adds the schools and writes to whoever leads each one that was only asked. */
export async function addSchoolsToTown(
  sent: z.input<typeof addTownSchools.input>,
): Promise<SchoolAnswer<Added>> {
  const answer = await changeSchool(addTownSchools, sent);

  if (answer.status !== "ready") {
    return answer;
  }

  const { added, asked } = answer.data;

  if (asked.length > 0) {
    const [town, { email: own, name }] = await Promise.all([
      readPlaceName(sent.schoolId),
      readAccount(),
    ]);

    await Promise.all(
      asked.map(async ({ id }) => {
        clearOther(id);

        await tell(id, ({ email, language, school }) =>
          sendSchoolTownAsk({
            email,
            language,
            person: name || own,
            school,
            town,
            url: toUrl(`/settings/town?school=${id}`),
          }),
        );
      }),
    );
  }

  return { data: { added: added.length, asked: asked.length }, status: "ready" };
}

/** Answers, and tells the town's office who said yes, since only it knows if that's who runs the school and lets it in. */
export async function answerTownAsk(
  sent: z.input<typeof answerTown.input>,
): Promise<SchoolAnswer<object>> {
  const answer = await changeSchool(answerTown, sent);

  if (answer.status !== "ready") {
    return answer;
  }

  clearOther(sent.townId);

  if (sent.isYes && answer.data.isNew) {
    const [school, { email: personEmail, name: person }] = await Promise.all([
      readListedName(sent.schoolId),
      readAccount(),
    ]);

    await tell(sent.townId, ({ email, language }) =>
      sendSchoolSaidYes({ email, language, person, personEmail, school, url: toUrl("/today") }),
    );
  }

  return answer;
}

/** Lets in the school whose yes the office got, or not. Whoever leads it hears a yes. */
export async function answerSchool(
  sent: z.input<typeof letSchoolIn.input>,
): Promise<SchoolAnswer<object>> {
  const answer = await changeSchool(letSchoolIn, sent);

  if (answer.status !== "ready") {
    return answer;
  }

  clearOther(sent.insideId);

  if (sent.isYes && answer.data.isNew) {
    const town = await readPlaceName(sent.schoolId);

    await tell(sent.insideId, (address) =>
      sendSchoolLetIn({ ...address, town, url: toUrl("/today") }),
    );
  }

  return answer;
}

/** The one of the two who didn't do it hears it. */
async function tellEnded({
  school,
  toId,
  town,
}: {
  school: string;
  toId: string;
  town: string;
}): Promise<void> {
  clearOther(toId);

  await tell(toId, ({ email, language }) =>
    sendSchoolTownEnded({ email, language, school, town, url: toUrl("/today") }),
  );
}

export async function leaveOwnTown(
  sent: z.input<typeof leaveTown.input>,
): Promise<SchoolAnswer<object>> {
  const answer = await changeSchool(leaveTown, sent);

  if (answer.status === "ready") {
    const [school, town] = await Promise.all([
      readPlaceName(sent.schoolId),
      readPlaceName(sent.townId),
    ]);

    await tellEnded({ school, toId: sent.townId, town });
  }

  return answer;
}

export async function letGoOfSchool(
  sent: z.input<typeof endTownSchool.input>,
): Promise<SchoolAnswer<object>> {
  const answer = await changeSchool(endTownSchool, sent);

  if (answer.status === "ready" && !answer.data.isGone) {
    await tellEnded({
      school: answer.data.name,
      toId: sent.insideId,
      town: await readPlaceName(sent.schoolId),
    });
  }

  return answer;
}
