import { type Filter } from "@zoonk/db";

/** A course of the company's page, live or not. */
export const onPageOf = (organizationId: string) =>
  ({
    academyCourse: true,
    archivedAt: { isNull: true },
    organizationId,
  }) satisfies Filter<"courses">;
