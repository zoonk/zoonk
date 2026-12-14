import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

export const listCodeLanguageDemand = cacheAdminData(async () =>
  prisma.codeLanguageDemand.findMany({ orderBy: [{ lessons: "desc" }, { language: "asc" }] }),
);
