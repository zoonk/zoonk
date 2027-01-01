"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { postStaffWrite } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

type FreshnessCommand = "checkNow" | "readAgain" | "stop";
export type FreshnessTargetKind = "exam" | "source";

function parseCommand(value: string | null): FreshnessCommand | null {
  return value === "checkNow" || value === "readAgain" || value === "stop" ? value : null;
}

function buildTarget({ id, kind }: { id: string | null; kind: string | null }) {
  if (!isUuid(id)) {
    return null;
  }

  if (kind === "exam") {
    return { examBlueprintId: id, kind: "exam" as const };
  }

  return kind === "source" ? { kind: "source" as const, sourceId: id } : null;
}

/** The API may be down locally, so a failed call returns an error message instead of throwing. */
export async function sendFreshnessCommandAction(formData: FormData): Promise<StaffWriteOutcome> {
  const session = await assertAdmin();
  const command = parseCommand(parseFormField(formData, "command"));
  const targetKind = parseFormField(formData, "targetKind");
  const targetId = parseFormField(formData, "targetId");
  const target = buildTarget({ id: targetId, kind: targetKind });

  if (!(command && target)) {
    return { approval: null, error: "Invalid freshness command." };
  }

  const { held, response } = await postStaffWrite({
    body: { command, target },
    formData,
    path: "/v1/freshness/commands",
    sessionToken: session.session.token,
  });

  if (held) {
    return held;
  }

  if (!response.ok) {
    return {
      approval: null,
      error: "Could not reach the API. Check that it is running and try again.",
    };
  }

  revalidatePath(target.kind === "exam" ? `/exams/jobs/${targetId}` : `/sources/${targetId}`);

  return { approval: null, error: null };
}
