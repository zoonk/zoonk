import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { readId } from "./read-query";

/** Which class's report an address asks for, and the term and the subject somebody picked in it. */
export function readClassReport(
  classId: string,
  query: { subject?: string | string[]; term?: string | string[] },
) {
  return {
    classId: isUuid(classId) ? classId : notFound(),
    subjectId: readId(query.subject) ?? null,
    termKey: typeof query.term === "string" ? query.term : null,
  };
}
