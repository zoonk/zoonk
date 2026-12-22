import { type BrandPersonDetail } from "@zoonk/core/brands/people/get-brand-person";
import { useExtracted, useFormatter } from "next-intl";
import { FactList } from "./fact-list";

export function PersonFacts({ person }: { person: BrandPersonDetail }) {
  const t = useExtracted();
  const format = useFormatter();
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
      value: format.dateTime(new Date(joinedAt), { dateStyle: "medium" }),
    },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return <FactList facts={facts} />;
}
