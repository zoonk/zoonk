"use server";

import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { correctProof } from "@zoonk/core/teams/proof/correct-proof";
import { readPastFrom } from "@zoonk/core/teams/proof/past-training";
import { keepSentFile, removeUnusedFile } from "@zoonk/core/teams/proof/proof-files";
import { readMyCertificatePhoto } from "@zoonk/core/teams/proof/read-certificate-photo";
import { answerCertificate, sendCertificate } from "@zoonk/core/teams/proof/sent-certificates";
import { addSignedSheet, recordTaught } from "@zoonk/core/teams/required/record-taught";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;
const NOT_FOUND = { status: "notFound" } as const;

function sentTo<Input extends z.ZodObject>(capability: { input: Input }) {
  return z.object({ company: z.string(), input: capability.input });
}

const taughtSchema = sentTo(recordTaught);
const sheetSchema = sentTo(addSignedSheet);
const certificateSchema = sentTo(sendCertificate);
const answerSchema = sentTo(answerCertificate);
const teamSchema = z.object({ company: z.string(), groupId: z.string() });

/** As many as one room holds. */
const MOST_IN_ROOM = 200;

type NamedPeople = TeamsAnswer<{ id: string; name: string }[]>;

/** Everybody in a team this person reaches, to mark who was in the room. */
async function readTeam(
  asked: z.output<typeof teamSchema>,
  { after, before = [] }: { after?: string; before?: { id: string; name: string }[] } = {},
): Promise<NamedPeople> {
  const { company, groupId } = asked;
  const page = await readTeams(listPeople, { company, input: { after, groupId } });

  if (page.status !== "ready") {
    return page;
  }

  const { next, people } = page.data;
  const all = [...before, ...people.map(({ id, name }) => ({ id, name }))];

  return next && all.length < MOST_IN_ROOM
    ? readTeam(asked, { after: next, before: all })
    : { data: all.slice(0, MOST_IN_ROOM), status: "ready" };
}

export async function findGroupPeopleAction(
  sent: Unchecked<z.input<typeof teamSchema>>,
): Promise<NamedPeople> {
  const { data } = teamSchema.safeParse(sent);
  return data ? readTeam(data) : INVALID;
}

/** A photo is kept for good before the change that names it, so no record ever points at one that expired. */
export async function recordTaughtAction(sent: Unchecked<z.input<typeof taughtSchema>>) {
  const { data } = taughtSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, input } = data;
  const { sheet } = input;

  return !sheet || (await keepSentFile({ company, url: sheet, whose: "company" }))
    ? changeTeams(recordTaught, { company, input })
    : NOT_FOUND;
}

export async function addSignedSheetAction(sent: Unchecked<z.input<typeof sheetSchema>>) {
  const { data } = sheetSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, input } = data;

  return (await keepSentFile({ company, url: input.sheet, whose: "company" }))
    ? changeTeams(addSignedSheet, { company, input })
    : NOT_FOUND;
}

export async function sendCertificateAction(sent: Unchecked<z.input<typeof certificateSchema>>) {
  const { data } = certificateSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, input } = data;

  return (await keepSentFile({ company, url: input.url, whose: "person" }))
    ? changeOwn(sendCertificate, { company, input })
    : NOT_FOUND;
}

/** Fills in what the photo they just sent says, for them to check. */
export async function readCertificatePhotoAction(
  company: Unchecked<string>,
  url: Unchecked<string>,
) {
  return typeof company === "string" && typeof url === "string"
    ? readMyCertificatePhoto({ company, url })
    : NOT_FOUND;
}

/** The photo of one that doesn't count goes once nothing names it. */
export async function answerCertificateAction(sent: Unchecked<z.input<typeof answerSchema>>) {
  const { data } = answerSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const answer = await changeTeams(answerCertificate, data);

  if (answer.status !== "ready") {
    return answer;
  }

  if (answer.data.unusedFile) {
    await removeUnusedFile(answer.data.unusedFile);
  }

  return { data: { added: answer.data.added }, status: "ready" as const };
}

export async function readPastListAction(company: Unchecked<string>, form: Unchecked<FormData>) {
  if (typeof company !== "string" || !(form instanceof FormData)) {
    return NOT_FOUND;
  }

  const file = form.get("file");
  const text = form.get("text");

  return readPastFrom({
    company,
    list:
      file instanceof File
        ? {
            bytes: new Uint8Array(await file.arrayBuffer()),
            contentType: file.type,
            fileName: file.name,
          }
        : { fileName: null, text: typeof text === "string" ? text : "" },
  });
}

const correctSchema = sentTo(correctProof);

export async function correctProofAction(sent: Unchecked<z.input<typeof correctSchema>>) {
  const { data } = correctSchema.safeParse(sent);
  return data ? changeTeams(correctProof, data) : INVALID;
}
