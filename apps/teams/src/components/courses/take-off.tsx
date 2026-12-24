"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { retireTrainingAction } from "@/lib/actions/training-actions";
import { getRequiredPath } from "@/lib/required-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useTakenOffWords } from "./taken-off-words";

type Course = {
  id: string;
  /** The law asks it of the company, so it can't leave the list. */
  isAsked: boolean;
  title: string;
};

function useAskedTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "Why a course can't leave a company's list: a law asks for it, from what the company said of itself.",
    message: "The law asks your company for this one",
  });
}

function InsteadRow({
  children,
  detail,
  href,
}: {
  children: string;
  detail: string;
  href: string;
}) {
  return (
    <ListRowLink href={href}>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
        <ListRowDescription>{detail}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** What a company does instead when it shouldn't be given, each one press away. */
function AskedSheet({ company, onClose }: { company: string; onClose: () => void }) {
  const t = useExtracted();
  const title = useAskedTitle();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            <InsteadRow
              detail={t({
                description:
                  "Under “It isn’t about us”: the answers of a company, such as how many people work there.",
                message: "Change what you told us",
              })}
              href={getRequiredPath(company, "/check")}
            >
              {t({
                description:
                  "Row for a company that says a law isn't about it. It opens what it told us of itself.",
                message: "It isn’t about us",
              })}
            </InsteadRow>
            <InsteadRow
              detail={t({
                description:
                  "Under “They take it somewhere else”: opens where a company sends a list of who took what and when.",
                message: "Send the list, and it counts",
              })}
              href={getRequiredPath(company, "/past")}
            >
              {t({
                description:
                  "Row for a company whose people take a training a law asks for at another school.",
                message: "They take it somewhere else",
              })}
            </InsteadRow>
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** What a menu about a course says of taking it off the company's list, and does. `back` is where it was listed. */
export function useTakeOff({
  back,
  company,
  course: { id: trainingId, isAsked, title },
}: {
  back: string;
  company: string;
  course: Course;
}) {
  const t = useExtracted();
  const router = useRouter();
  const askedTitle = useAskedTitle();
  const words = useTakenOffWords();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return {
    label: t("Take it off the list"),
    press: () => setIsOpen(true),
    sheet:
      isOpen &&
      (isAsked ? (
        <AskedSheet company={company} onClose={close} />
      ) : (
        <ConfirmDialog
          action={t("Take it off")}
          busy={pending}
          description={words}
          onClose={close}
          onConfirm={() =>
            change(() => retireTrainingAction(company, { trainingId }), {
              onReady: () => router.push(back),
              refusals: { required: askedTitle },
            })
          }
          title={t({
            description: "Asks before a course leaves a company's list. {title} is the course.",
            message: "Take {title} off the list?",
            values: { title },
          })}
        />
      )),
  };
}
