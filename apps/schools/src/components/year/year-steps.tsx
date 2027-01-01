"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "@/components/look/school-cover";
import { getPapersPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { closeYearAction, dropDraftAction, openYearAction } from "@/lib/year-actions";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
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
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type YearView } from "./year-view";

type Year = Pick<YearView, "ends" | "id" | "name" | "openClasses" | "starts" | "state">;

function OpenClasses({ openClasses }: Pick<Year, "openClasses">) {
  return (
    <ListGroup>
      {openClasses.map(({ id: classId, name: className }) => (
        <ListRowLink href={`${getPapersPath(classId)}?show=print`} key={classId}>
          <ListRowContent>
            <ListRowTitle>{className}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

function CloseYear({ year: { id, name, openClasses } }: { year: Year }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [step, setStep] = useState<"classes" | "confirm" | null>(null);
  const label = t({ description: "Ends a school year for good.", message: "Close the year" });
  const close = () => setStep(null);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        size="lg"
        onClick={() => setStep(openClasses.length > 0 ? "classes" : "confirm")}
      >
        {label}
      </Button>
      {step === "classes" && (
        <Drawer open onOpenChange={(open) => !open && close()}>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>
                {t({
                  description:
                    "Over what a class still misses before its school year can be closed.",
                  message: "Before the year closes",
                })}
              </DrawerTitle>
            </SheetHeader>
            <DrawerContent className="pt-2">
              <OpenClasses openClasses={openClasses} />
            </DrawerContent>
            <DrawerFooter>
              <Button
                size="lg"
                variant="outline"
                aria-haspopup="dialog"
                onClick={() => setStep("confirm")}
              >
                {t("Close anyway")}
              </Button>
            </DrawerFooter>
          </DrawerPopup>
        </Drawer>
      )}
      <AlertDialog onOpenChange={(open) => !open && close()} open={step === "confirm"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Close {year}?", { year: name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Everyone can still read it. Nobody can change its grades, attendance or classes again.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={pending}
              enter="off"
              onClick={() => change(() => closeYearAction(id), { onDone: close })}
            >
              {label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DraftYear({ year: { id, name } }: { year: Year }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const { change: drop, pending: dropping } = useChange();

  return (
    <SchoolCover
      picture={getKindPicture("plan")}
      title={t({
        description: "On a school year being prepared: teachers and students don't see it yet.",
        message: "Only the office sees {year} until you open it",
        values: { year: name },
      })}
      actions={
        <>
          <Button busy={pending} onClick={() => change(() => openYearAction(id))} size="lg">
            {t({
              description:
                "Turns a school year that was being prepared into the one everyone uses.",
              message: "Open the year",
            })}
          </Button>
          <Button
            busy={dropping}
            onClick={() =>
              drop(() => dropDraftAction(id), {
                onDone: () => router.replace("/settings/year"),
                why: { inUse: t("Someone already planned a class in it, so it stays.") },
              })
            }
            size="lg"
            className={ON_COVER_CLASS}
            variant="outline"
          >
            {t({
              description: "Throws away a school year that was being prepared, to make it again.",
              message: "Start over",
            })}
          </Button>
        </>
      }
    />
  );
}

export function YearStep({
  canClose,
  canPrepare,
  year,
}: {
  canClose: boolean;
  canPrepare: boolean;
  year: Year;
}) {
  const today = useIsoToday();
  const t = useExtracted();

  if (year.state === "draft") {
    return (
      <CoverShelf>
        <DraftYear year={year} />
      </CoverShelf>
    );
  }

  const over = canClose && year.state === "open" && year.ends < today;

  if (!over && !canPrepare) {
    return null;
  }

  const firstYear = year.starts.split("-", 1)[0];

  const next =
    firstYear === year.ends.split("-", 1)[0]
      ? t("Get {year} ready", { year: String(Number(firstYear) + 1) })
      : t("Get next year ready");

  return (
    <CoverShelf>
      <SchoolCover
        picture={getKindPicture("plan")}
        title={over ? t("{year} is over", { year: year.name }) : t("Next year")}
        actions={
          <>
            {over && <CloseYear year={year} />}
            {canPrepare && (
              <LearnLink
                className={buttonVariants({
                  className: over ? ON_COVER_CLASS : undefined,
                  size: "lg",
                  variant: over ? "outline" : "default",
                })}
                href={`/settings/year/next?from=${year.id}`}
              >
                {next}
              </LearnLink>
            )}
          </>
        }
      />
    </CoverShelf>
  );
}
