import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

export const listCodeLanguageDemand = cacheAdminData(async () =>
  prisma.orm.public.CodeLanguageDemand.orderBy([
    (row) => row.lessons.desc(),
    (row) => row.language.asc(),
  ]).all(),
);
