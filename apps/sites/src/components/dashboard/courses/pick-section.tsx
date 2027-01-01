"use client";

import { type MaterialSection } from "@zoonk/core/brands/draft-asks/read-course-material";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";

/** The courses a site holds. Pressing one is what costs, so its price is on every one. */
export function PickSection({
  onPick,
  price,
  sections,
}: {
  onPick: (section: MaterialSection) => void;
  price: string;
  sections: readonly MaterialSection[];
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">
          {t({
            description:
              "Over the courses found at an address a company gave, to pick the one to make.",
            message: "Which one first?",
          })}
        </h2>
        <p className="text-muted-foreground">
          {t({
            description:
              "Under “Which one first?”: how many courses an address holds, and what planning each one costs. {price} is an estimate, such as “About $0.05”.",
            message: "{count, plural, one {# course} other {# courses}} · {price} each",
            values: { count: sections.length, price },
          })}
        </p>
      </header>
      <ListGroup>
        {sections.map((section) => (
          <ListRowButton chevron key={section.address} onClick={() => onPick(section)}>
            <ListRowContent>
              <ListRowTitle>{section.title}</ListRowTitle>
              <ListRowDescription>
                {t("{count, plural, one {# page} other {# pages}}", { count: section.lessons })}
              </ListRowDescription>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </div>
  );
}
