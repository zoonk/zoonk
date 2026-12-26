"use client";

import { YesNo } from "@/components/steps/list-parts";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";

/** More than these are folded, so somebody with nothing to say of them gets past in one step. */
const FEW_MISSING = 3;

export function NotOnList({
  left,
  missing,
  onChange,
}: {
  left: ReadonlySet<string>;
  missing: readonly { id: string; name: string }[];
  onChange: (id: string, isGone: boolean) => void;
}) {
  const t = useExtracted();

  if (missing.length === 0) {
    return null;
  }

  const rows = (
    <ListGroup>
      {missing.map(({ id, name }) => (
        <ListRow key={id}>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
          <YesNo
            isYes={left.has(id)}
            label={name}
            no={t({
              description: "Somebody missing on a new list still works there.",
              message: "Still here",
            })}
            onChange={(isGone) => onChange(id, isGone)}
            yes={t({
              description: "Somebody missing on a new list stopped working there.",
              message: "Left",
            })}
          />
        </ListRow>
      ))}
    </ListGroup>
  );

  return (
    <PageSection>
      <PageSectionTitle>{t("Not on this list")}</PageSectionTitle>
      {missing.length > FEW_MISSING ? (
        <QuietDisclosure
          label={t({
            description:
              "Opens the people a company has who aren't on its new list, to say who left. Everybody stays unless somebody says so.",
            message:
              "{count, plural, one {# person. Did they leave?} other {# people. Did any leave?}}",
            values: { count: missing.length },
          })}
        >
          {rows}
        </QuietDisclosure>
      ) : (
        rows
      )}
    </PageSection>
  );
}
