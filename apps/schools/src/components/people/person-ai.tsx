"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { recordAiChoiceAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type seeAiNoes } from "@zoonk/core/schools/ai/family-no";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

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

  // Only an adult of theirs says yes or no, and a new student may have none yet.
  if (adults.length + noes.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Artificial intelligence")}</PageSectionTitle>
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
