import { getViewerDay } from "@/lib/viewer-day";
import { type BrandPersonDetail } from "@zoonk/core/brands/people/get-brand-person";
import { getExtracted, getFormatter } from "next-intl/server";
import { FactList } from "./fact-list";

export async function PersonFacts({ person }: { person: BrandPersonDetail }) {
  const [t, format, day] = await Promise.all([getExtracted(), getFormatter(), getViewerDay()]);
  const { email, followsOnly, joinedAt, lessons, username, wants } = person;

  const facts = [
    { name: t("Email"), value: email },
    username && { name: t("Username"), value: `@${username}` },
    wants && {
      name: t({
        description: "What a person asked a company for, in their own words.",
        message: "Asked",
      }),
      value: wants,
    },
    lessons > 0 && { name: t("Lessons done"), value: format.number(lessons) },
    {
      name: followsOnly ? t("Follows you since") : t("Since"),
      value: day(joinedAt, { dateStyle: "medium" }),
    },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return <FactList facts={facts} />;
}
