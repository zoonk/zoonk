"use client";

import { useChange } from "@/components/use-change";
import { setCoursePolicyAction } from "@/lib/actions/training-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FileSignatureIcon, FileTextIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useCourseRefusals } from "./use-refusals";

/** The company's documents that were read whole, which is what somebody can sign. */
export type SignableDocument = { id: string; title: string };

function SignableRows({
  busy,
  documents,
  onPick,
}: {
  busy: boolean;
  documents: readonly SignableDocument[];
  onPick: (documentId: string) => void;
}) {
  return (
    <ListGroup>
      {documents.map(({ id, title }) => (
        <ListRowButton chevron={false} disabled={busy} key={id} onClick={() => onPick(id)}>
          <ListRowIcon>
            <FileTextIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** Which document people read and sign, its newer words, and the way to stop asking. */
function SigningSheet({
  company,
  documents,
  onClose,
  training: { id: trainingId, policy },
}: {
  company: string;
  documents: readonly SignableDocument[];
  onClose: () => void;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const others = documents.filter(({ id }) => id !== policy?.documentId);

  const save = (documentId: string | null) =>
    change(() => setCoursePolicyAction(company, { documentId, trainingId }), {
      onReady: onClose,
      refusals,
    });

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Title of a sheet that picks a company's document people read and sign to finish a course.",
              message: "Something to sign",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2 pb-6">
          {policy && (
            <article className="flex flex-col gap-2">
              <h3 className="font-medium">{policy.title}</h3>
              <p
                className="text-muted-foreground max-h-60 overflow-y-auto text-sm whitespace-pre-line"
                lang={policy.language}
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A keyboard scrolls it too.
                tabIndex={0}
              >
                {policy.words}
              </p>
              {policy.isOld && (
                <Button
                  busy={pending}
                  onClick={() => save(policy.documentId)}
                  size="lg"
                  variant="outline"
                >
                  {t({
                    description:
                      "A button. A document people sign changed: from now on they sign its new words.",
                    message: "Use its new words",
                  })}
                </Button>
              )}
            </article>
          )}
          {others.length > 0 ? (
            <SignableRows busy={pending} documents={others} onPick={save} />
          ) : (
            !policy && <p>{t("Add the document in Documents first.")}</p>
          )}
        </DrawerContent>
        {policy && (
          <DrawerFooter>
            <Button
              busy={pending}
              className="flex-1"
              onClick={() => save(null)}
              size="lg"
              variant="outline"
            >
              {t({
                description: "A button. Takes a part out of a course.",
                message: "Take it out",
              })}
            </Button>
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/** What a course asks people to read and sign, after everything else in it, or the way to add it. */
export function CourseSigning({
  company,
  documents,
  training,
}: {
  company: string;
  documents: readonly SignableDocument[];
  training: SeenTraining;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const { policy } = training;

  return (
    <li>
      <ListRowButton chevron={policy !== null} onClick={() => setIsOpen(true)}>
        <ListRowLeading>
          {policy ? (
            <FileSignatureIcon aria-hidden="true" className="text-muted-foreground size-4" />
          ) : (
            <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
          )}
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>
            {policy
              ? policy.title
              : t({
                  description:
                    "Title of a sheet that picks a company's document people read and sign to finish a course.",
                  message: "Something to sign",
                })}
          </ListRowTitle>
        </ListRowContent>
        {policy?.isOld && (
          <ListRowTrailing>
            {t({ description: "The first language changed since.", message: "Out of date" })}
          </ListRowTrailing>
        )}
      </ListRowButton>
      {isOpen && (
        <SigningSheet
          company={company}
          documents={documents}
          onClose={() => setIsOpen(false)}
          training={training}
        />
      )}
    </li>
  );
}

/** A document people sign with no course around it: its words as they were put here, and its newer ones. */
export function DocumentToSign({
  company,
  policy,
  trainingId,
}: {
  company: string;
  policy: NonNullable<SeenTraining["policy"]>;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const { documentId, isOld, language, words } = policy;

  return (
    <>
      {isOld && documentId && (
        <div className="flex flex-col items-start gap-3">
          <p className="font-medium">
            {t({
              description: "Over a document people sign, once the document itself changed.",
              message: "This document changed after people signed it.",
            })}
          </p>
          <Button
            busy={pending}
            onClick={() =>
              change(() => setCoursePolicyAction(company, { documentId, trainingId }), { refusals })
            }
            size="lg"
          >
            {t({
              description: "A button. Asks whoever signed a document to sign its new words.",
              message: "Ask them again",
            })}
          </Button>
        </div>
      )}
      <article className="leading-7 whitespace-pre-line" lang={language}>
        {words}
      </article>
    </>
  );
}
