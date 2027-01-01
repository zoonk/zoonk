"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { recordAiChoiceAction } from "@/lib/family-actions";
import { getPersonPartPath } from "@/lib/person-paths";
import { useChange } from "@/lib/use-change";
import { type seeAiNoes } from "@zoonk/core/schools/ai/family-no";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** Each adult's no to AI for one child, and a way to write down one that was said at the counter. */
export function PersonAi({
  adults,
  noes,
  personId,
}: z.output<typeof seeAiNoes.output> & { personId: string }) {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();
  const { change, pending } = useChange();
  const [isAsking, setIsAsking] = useState(false);
  const [adultId, setAdultId] = useState(adults[0]?.id ?? "");

  if (adults.length === 0 && noes.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={getPersonPartPath({ ask: "add", part: "family", personId })} size="lg">
              {t("Add an adult")}
            </EnterLink>
          }
          ground="unwritten"
          picture={getKindPicture("home")}
          title={t({
            description: "Students the school has no parent or other adult for.",
            message: "No adult yet",
          })}
        />
      </CoverShelf>
    );
  }

  return (
    <PageSection>
      <ListGroup>
        {noes.map(({ adultId: id, at, name }) => (
          <ListRow className="items-center" key={id}>
            <ListRowIcon>
              <SparklesIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("{name} said no", { name })}</ListRowTitle>
              <ListRowDescription>{formatDay(at)}</ListRowDescription>
            </ListRowContent>
            <Button
              disabled={pending}
              onClick={() =>
                change(() => recordAiChoiceAction({ adultId: id, mayUse: true, personId }))
              }
              size="sm"
              variant="ghost"
            >
              {t({
                description: "[button] An adult of a student's no longer says no to AI.",
                message: "They changed their mind",
              })}
            </Button>
          </ListRow>
        ))}
        {adults.length > 0 && (
          <ListRowButton
            onClick={() => {
              setAdultId(adults[0]?.id ?? "");
              setIsAsking(true);
            }}
          >
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("The family says no")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>
      {isAsking && (
        <FormSheet
          action={t("Save")}
          busy={pending}
          canSave={adultId !== ""}
          onClose={() => setIsAsking(false)}
          onSubmit={() =>
            change(() => recordAiChoiceAction({ adultId, mayUse: false, personId }), {
              onDone: () => setIsAsking(false),
            })
          }
          title={t("Who said no?")}
        >
          <ChoiceRows
            choices={adults.map(({ id, name }) => ({ label: name, value: id }))}
            label={t("Who said no?")}
            onChange={setAdultId}
            value={adultId}
          />
        </FormSheet>
      )}
    </PageSection>
  );
}
