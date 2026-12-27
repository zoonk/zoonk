"use client";

import { forgetChildAction } from "@/lib/data-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { LockIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HoldSheet } from "./hold-sheet";
import { TakeRecordsRow } from "./take-records-row";

/** What a school does with one student's records: gives them, keeps them for a case, or deletes them. */
export function FamilyAsks({
  hasFamily,
  hasLeft,
  name,
  personId,
  schoolId,
}: {
  /** False for a grown-up, who asks for themselves. */
  hasFamily: boolean;
  /** Only then can anything be deleted. */
  hasLeft: boolean;
  name: string;
  personId: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const [asking, setAsking] = useState<"delete" | "hold" | null>(null);

  const { change, pending } = useChange({
    held: t("These can’t be deleted yet. See why in Settings, under Students’ data."),
    stillHere: t("{name} still studies here. Say they left first.", { name }),
  });

  const forget = () =>
    change(() => forgetChildAction({ personId }), {
      onDone: ({ isGone }) => {
        setAsking(null);
        showSuccessToast(isGone ? t("Deleted") : t("They’ll be gone by tomorrow."));
      },
    });

  return (
    <PageSection>
      <PageSectionTitle>{t("Their records")}</PageSectionTitle>
      <ListGroup>
        <TakeRecordsRow
          title={hasFamily ? t("Download for the family") : t("Download for the student")}
          whose={{ personId }}
        >
          {hasFamily
            ? t("Grades, absences, work, and the notes the family can read.")
            : t("Grades, absences and work.")}
        </TakeRecordsRow>
        <ListRowButton onClick={() => setAsking("hold")}>
          <ListRowIcon>
            <LockIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Don’t delete yet")}</ListRowTitle>
            <ListRowDescription>{t("For a court or an open dispute.")}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
        {hasLeft && (
          <ListRowButton onClick={() => setAsking("delete")}>
            <ListRowIcon>
              <Trash2Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Delete")}</ListRowTitle>
              <ListRowDescription>
                {hasFamily ? t("When the family asks.") : t("When the student asks.")}
              </ListRowDescription>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>
      <HoldSheet
        onClose={() => setAsking(null)}
        open={asking === "hold"}
        personId={personId}
        schoolId={schoolId}
      />
      <AlertDialog onOpenChange={(open) => !open && setAsking(null)} open={asking === "delete"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Delete {name}’s records?", { name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Their work, notes, messages and family go for good. Their classes, grades and attendance stay, since your school may have to prove them.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction busy={pending} enter="off" onClick={forget} variant="destructive">
              {t("Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageSection>
  );
}
