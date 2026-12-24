"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { askToCorrectAlertAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type seeFamily } from "@zoonk/core/schools/families/family-people";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { CircleAlertIcon, CircleDashedIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type Family = z.output<typeof seeFamily.output>;

/**
 * What everyone at school who's with the child reads, in the school's words, and one way to say it's wrong or
 * something is missing. It changes nothing until the office does.
 */
export function WhatWeKnow({
  family: { alerts, askedAlert },
  personId,
}: {
  family: Family;
  personId: string;
}) {
  const t = useExtracted();
  const [isWriting, setIsWriting] = useState(false);
  const [words, setWords] = useState("");
  const { change, pending } = useChange();
  const say = (said: string | null) => () => askToCorrectAlertAction({ personId, words: said });

  return (
    <PageSection>
      <PageSectionTitle>{t("What everyone with your child knows")}</PageSectionTitle>
      <ListGroup>
        {alerts.map((alert) => (
          <ListRow key={alert}>
            <ListRowIcon className="text-warning">
              <CircleAlertIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="whitespace-pre-line">{alert}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
        {askedAlert ? (
          <ListRow className="items-center">
            <ListRowIcon>
              <CircleDashedIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="whitespace-pre-line">{askedAlert}</ListRowTitle>
              <ListRowDescription>{t("Waiting for the office")}</ListRowDescription>
            </ListRowContent>
            <ListRowTrailing>
              <Button
                disabled={pending}
                onClick={() => change(say(null))}
                size="sm"
                variant="ghost"
              >
                {t("Undo")}
              </Button>
            </ListRowTrailing>
          </ListRow>
        ) : (
          <ListRowButton onClick={() => setIsWriting(true)}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {alerts.length > 0
                  ? t({
                      description:
                        "To a parent, under what the school tells teachers about their child, such as an allergy.",
                      message: "Something is wrong or missing",
                    })
                  : t("Add an allergy or a medicine")}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>
      {isWriting && (
        <FormSheet
          action={t("Tell the office")}
          busy={pending}
          canSave={words.trim() !== ""}
          onClose={() => setIsWriting(false)}
          onSubmit={() =>
            change(say(words), {
              onDone: () => {
                setWords("");
                setIsWriting(false);
              },
            })
          }
          title={t("What should everyone know?")}
        >
          <Textarea
            aria-label={t("What should everyone know?")}
            autoFocus
            maxLength={2000}
            onChange={(event) => setWords(event.target.value)}
            rows={3}
            value={words}
          />
        </FormSheet>
      )}
    </PageSection>
  );
}
