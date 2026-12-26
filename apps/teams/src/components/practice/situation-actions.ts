"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { showChange } from "@zoonk/core/cache/show-change";
import {
  addReadySituation,
  openSituation,
  saveSituationPage,
} from "@zoonk/core/practice/situations";
import { askSituationTest } from "@zoonk/core/practice/test-situation";
import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const FAILED = { isFailed: true } as const;
const readySchema = z.object({ company: z.string(), readyId: z.string() });
const saveSchema = saveSituationPage.input.extend({ company: z.string() });
const testSchema = askSituationTest.input.extend({ company: z.string() });
const openSchema = openSituation.input.extend({ company: z.string() });

export async function addReadyAction(sent: Unchecked<z.infer<typeof readySchema>>) {
  const parsed = readySchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, readyId } = parsed.data;
  const added = await changeTeams(addReadySituation, { company, input: { readyId } });

  return added.status === "ready"
    ? { href: getCompanyPath(company, `/practice/situation/${added.data.situationId}`) }
    : FAILED;
}

export async function saveSituationAction(sent: Unchecked<z.infer<typeof saveSchema>>) {
  const parsed = saveSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { channels, company, page, situationId } = parsed.data;

  const saved = await changeTeams(saveSituationPage, {
    company,
    input: { channels, page, situationId },
  });

  showChange();
  return saved.status === "ready" ? null : FAILED;
}

export async function openSituationAction(sent: Unchecked<z.infer<typeof openSchema>>) {
  const parsed = openSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, isOpen, situationId } = parsed.data;
  const opened = await changeTeams(openSituation, { company, input: { isOpen, situationId } });
  showChange();
  return opened.status === "ready" ? null : FAILED;
}

export async function testSituationAction(sent: Unchecked<z.infer<typeof testSchema>>) {
  const parsed = testSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, situationId } = parsed.data;
  const asked = await changeTeams(askSituationTest, { company, input: { situationId } });

  if (asked.status === "ready") {
    return null;
  }

  return asked.status === "refused" ? { ...FAILED, reason: asked.reason } : FAILED;
}
