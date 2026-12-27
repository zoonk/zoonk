"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { type RequestedPage } from "@zoonk/core/page-requests/_utils/page-course";
import { requestPage } from "@zoonk/core/page-requests/request-page";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export type FoundPage = {
  id: string;
  /** Null while nobody can open it. */
  link: string | null;
  missing: RequestedPage["missing"];
  title: string;
};

type PageOutcome = StaffWriteOutcome & { found: FoundPage | null };

const ERRORS = {
  forbidden: "Your account can't make pages.",
  invalid: "Check the name, the country and the link.",
  notStarted: "It couldn't start. Try again in a minute.",
  unauthorized: "Your session ended. Reload the page.",
} as const;

export async function requestPageAction(formData: FormData): Promise<PageOutcome> {
  await assertAdmin();

  const kind = parseFormField(formData, "kind");

  const result = await requestPage({
    approval: readApproval(formData),
    finish: parseFormField(formData, "finish") === "1",
    input: {
      country: parseFormField(formData, "country") || null,
      kind,
      language: parseFormField(formData, "language"),
      name: parseFormField(formData, "name"),
      noticeUrl: parseFormField(formData, "noticeUrl") || null,
    },
  });

  if (isStaffWriteHold(result)) {
    return { ...holdOutcome(result), found: null };
  }

  if (result.status === "exists") {
    const { id, missing, open, title } = result.page;
    const link = open ? getCoursePageUrl(result.page) : null;
    return { approval: null, error: null, found: { id, link, missing, title } };
  }

  revalidatePath(kind === "exam" ? "/exams" : "/courses");

  return {
    approval: null,
    error: result.status === "making" ? null : ERRORS[result.status],
    found: null,
  };
}
