"use client";

import { sayStillRightAction } from "@/lib/actions/keep-right-actions";
import { type seeProgress } from "@zoonk/core/teams/results/see-progress";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { LanguagesIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { useLanguageName } from "../given/given-title";
import { useChange } from "../use-change";

type Props = {
  /** What it was written from, for whoever writes the company's courses. */
  children?: React.ReactNode;
  company: string;
  /** Where another language is added. */
  languagesHref?: string;
} & Pick<z.output<typeof seeProgress.output>, "keeper" | "languages" | "trainingId">;

/** One person keeps it right, and is asked again every six months whether it still is. */
export function Keeper({ children, company, keeper, languages, languagesHref, trainingId }: Props) {
  const t = useExtracted();
  const format = useFormatter();
  const nameOf = useLanguageName();
  const { change, pending } = useChange();

  const languageRow = (
    <>
      <ListRowIcon>
        <LanguagesIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "[language-list] Title over the languages a course is in.",
            id: "languageList",
            message: "Languages",
          })}
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{format.list(languages.map((code) => nameOf(code)))}</ListRowTrailing>
    </>
  );

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Title over the person who keeps a course true, its documents and the languages it's in.",
          message: "Who keeps it right",
        })}
      </PageSectionTitle>
      <ListGroup>
        {keeper && (
          <ListRow className="items-center">
            <ListRowLeading>
              <PersonAvatar person={keeper} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{keeper.name}</ListRowTitle>
            </ListRowContent>
            {keeper.canSay && (
              <Button
                busy={pending}
                onClick={() =>
                  change(() => sayStillRightAction({ company, input: { trainingId } }))
                }
                size="sm"
                variant="outline"
              >
                {t({
                  description: "A button. What a course teaches is still true.",
                  message: "It’s still right",
                })}
              </Button>
            )}
          </ListRow>
        )}
        {children}
        {languages.length > 0 &&
          (languagesHref ? (
            <ListRowLink href={languagesHref}>{languageRow}</ListRowLink>
          ) : (
            <ListRow>{languageRow}</ListRow>
          ))}
      </ListGroup>
    </PageSection>
  );
}
