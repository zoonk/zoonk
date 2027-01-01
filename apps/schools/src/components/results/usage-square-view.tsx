"use client";

import { type UseSquare } from "@zoonk/core/schools/results/read-use";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { GroupRow } from "./share-row";
import { useUsageWords } from "./use-usage-words";

/** Each class of a school, or each school of a town, by its name and never by its number. */
export function UsageSquareView({
  isTown,
  parts,
  toPath,
}: Pick<UseSquare, "parts"> & {
  isTown: boolean;
  /** What each opens, by its id. */
  toPath: Partial<Record<string, string>>;
}) {
  const t = useExtracted();
  const { sayEach } = useUsageWords();

  return (
    <PageSection>
      <PageSectionTitle>
        {isTown
          ? t("Schools")
          : t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ListGroup>
        {parts.map(({ each, id, name, share }) => (
          <GroupRow
            href={toPath[id]}
            isBesideLinks={parts.some((one) => toPath[one.id])}
            key={id}
            name={name}
            share={share}
            under={sayEach(each)}
          />
        ))}
      </ListGroup>
    </PageSection>
  );
}
