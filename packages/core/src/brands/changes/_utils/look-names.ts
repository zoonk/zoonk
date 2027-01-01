import "server-only";
import { db } from "@zoonk/db";
import { type StoredChange } from "../../../content-fixes/contract";
import { listCompanyCourses } from "../../lessons/company-courses";
import { listCompanyFonts } from "../../look/company-fonts";
import { type CompanyFont } from "../../look/draw-look";
import { listFontIds, toCompanyLook } from "../../look/get-company-look";
import { type LookSampleWords } from "./review-item";

export type LookNames = { fonts: CompanyFont[]; sample: LookSampleWords };

function listLooks(changes: readonly StoredChange[]) {
  return changes
    .flatMap((change) => (change.model === "BrandSite" && "fields" in change ? change.fields : []))
    .filter(({ field }) => field === "look")
    .flatMap(({ after, before }) => [toCompanyLook(after), toCompanyLook(before)])
    .filter((look) => look !== null);
}

/** What the changes' looks are drawn with: their typefaces, and what the company's page says first. */
export async function loadLookNames({
  changes,
  organizationId,
}: {
  changes: readonly StoredChange[];
  organizationId: string;
}): Promise<LookNames | null> {
  const looks = listLooks(changes);

  if (looks.length === 0) {
    return null;
  }

  const company = await db.query.organizations.findFirst({
    columns: { name: true },
    where: { id: organizationId },
    with: {
      brandPages: { columns: { language: true, line: true } },
      brandSite: { columns: { languages: true } },
    },
  });

  const language = company?.brandSite?.languages[0] ?? "en";

  const [fonts, [lesson]] = await Promise.all([
    listCompanyFonts({ ids: looks.flatMap((look) => listFontIds(look)), organizationId }),
    listCompanyCourses({ language, organizationId }),
  ]);

  const line = company?.brandPages.find((page) => page.language === language)?.line;

  return {
    fonts,
    sample: {
      lesson: lesson ? { cover: lesson.cover, title: lesson.title } : null,
      title: line ?? company?.name ?? "",
    },
  };
}
