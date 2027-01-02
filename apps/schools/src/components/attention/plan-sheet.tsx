"use client";

import { TextField } from "@/components/app/text-field";
import { getStudentPath } from "@/lib/school-paths";
import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { Door, Doors } from "../look/doors";
import { type Talks, planTalkAction } from "./talk-actions";
import { useReasonText } from "./use-reason-text";
import { useTalkChange } from "./use-talk-change";

const MAX_STEP = 120;

type PlanProps = {
  languages: string[];
  onClose: () => void;
  onEnd: () => void;
  /** Null where no law asks for a letter. */
  onNotice: (() => void) | null;
  onPlanned: (plan: Pick<TalkRow, "nextStep" | "owner">) => void;
  onStale: () => void;
  people: Talks["people"];
  talk: TalkRow;
};

function NoticeButton({ onNotice }: { onNotice: () => void }) {
  const t = useExtracted();

  return (
    <Button className="self-start" edge="start" onClick={onNotice} variant="ghost">
      <FileTextIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "Prints the letter the law asks for about a student's absences.",
        message: "Print the notice",
      })}
    </Button>
  );
}

/** What a team does most often about a student, each a picture to press. */
function PickStep({
  name,
  onClose,
  onEnd,
  onNotice,
  onPick,
}: Pick<PlanProps, "onClose" | "onEnd" | "onNotice"> & {
  name: string;
  /** Null is something else, which they write. */
  onPick: (step: string | null) => void;
}) {
  const t = useExtracted();

  const steps = [
    {
      kind: "call",
      title: t({
        description: "[suggestion] Something to do about a student.",
        message: "Call home",
      }),
    },
    {
      kind: "talk",
      title: t({
        description: "[suggestion] Something to do about a student.",
        message: "Talk after class",
      }),
    },
    {
      kind: "practice",
      title: t({
        description: "[suggestion] Something to do about a student.",
        message: "Practice in class",
      }),
    },
    {
      kind: "home",
      title: t({
        description: "[suggestion] Something to do about a student.",
        message: "Meet the family",
      }),
    },
  ] as const;

  return (
    <Drawer onOpenChange={(next) => !next && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "[question] Asks a school's team what it does next about one student.",
              message: "What’s next for {name}?",
              values: { name },
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-4">
          <Doors>
            {steps.map(({ kind, title }) => (
              <Door key={kind} kind={kind} open={{ onClick: () => onPick(title) }} title={title} />
            ))}
            <Door
              kind="somethingElse"
              open={{ onClick: () => onPick(null) }}
              title={t({
                description:
                  "Something to do about a student that isn't on the list. Opens a field.",
                message: "Something else",
              })}
            />
            <Door
              kind="nothing"
              open={{ onClick: onEnd }}
              title={t({
                description: "Takes a student off the week's list, with nothing to do about them.",
                message: "Nothing to do",
              })}
            />
          </Doors>
          {onNotice && <NoticeButton onNotice={onNotice} />}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** What the team does next for one student and who has it. */
function StepForm({
  first,
  languages,
  onClose,
  onEnd,
  onNotice,
  onPlanned,
  onStale,
  people,
  talk,
}: PlanProps & { first: string }) {
  const t = useExtracted();
  const id = useId();
  const toText = useReasonText(languages);
  const choices = people.filter((person) => talk.ownerIds.includes(person.id));
  const [onlyChoice, ...others] = choices;
  const [step, setStep] = useState(first);

  const [ownerId, setOwnerId] = useState(
    talk.owner?.id ?? (others.length === 0 ? onlyChoice?.id : null) ?? "",
  );

  const { change, pending } = useTalkChange(onStale, {
    notTheirStudent: t("They don’t have this student anymore. Pick someone else."),
  });

  return (
    <FormSheet
      busy={pending}
      canSave={step.trim() !== "" && ownerId !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            planTalkAction({
              nextStep: step,
              ownerId,
              personId: talk.personId,
              replaces: talk.nextStep,
            }),
          {
            onDone: () =>
              onPlanned({
                nextStep: step.trim(),
                owner: choices.find((person) => person.id === ownerId) ?? null,
              }),
          },
        )
      }
      title={talk.name}
    >
      {talk.reasons.length > 0 && (
        <p className="text-muted-foreground text-sm wrap-anywhere">
          <FactSegments facts={talk.reasons.map((reason) => toText(reason, talk.scale))} />
        </p>
      )}
      <TextField
        autoComplete="off"
        autoFocus={first === ""}
        label={t({ description: "What a team does next about a student.", message: "Next step" })}
        maxLength={MAX_STEP}
        onChange={setStep}
        value={step}
      />
      <Field>
        <FieldLabel htmlFor={`${id}-owner`}>
          {t({
            description: "[by-whom] Which adult does the next step about a student.",
            id: "byWhom",
            message: "Who",
          })}
        </FieldLabel>
        <NativeSelect
          id={`${id}-owner`}
          onChange={(event) => setOwnerId(event.target.value)}
          value={ownerId}
        >
          <NativeSelectOption value="" />
          {choices.map((person) => (
            <NativeSelectOption key={person.id} value={person.id}>
              {person.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {talk.nextStep && (
        <div className="-mx-3 flex flex-wrap gap-2">
          <LearnLink
            className={buttonVariants({ variant: "ghost" })}
            href={getStudentPath(talk.personId)}
          >
            {t({
              description: "Opens a student's own page. {name} is the student.",
              message: "{name}’s page",
              values: { name: talk.name },
            })}
          </LearnLink>
          <Button onClick={onEnd} variant="ghost">
            {t({
              description: "Takes a student off the week's list, with nothing to do about them.",
              message: "Nothing to do",
            })}
          </Button>
          {onNotice && <NoticeButton onNotice={onNotice} />}
        </div>
      )}
    </FormSheet>
  );
}

/** What's next for one student: a picture of what teams do most, then who does it. One already planned opens to change. */
export function PlanSheet(props: PlanProps) {
  const { onClose, onEnd, onNotice, talk } = props;
  const [step, setStep] = useState(talk.nextStep);
  const [isWriting, setIsWriting] = useState(false);

  return step === null && !isWriting ? (
    <PickStep
      name={talk.name}
      onClose={onClose}
      onEnd={onEnd}
      onNotice={onNotice}
      onPick={(picked) => {
        setStep(picked);
        setIsWriting(true);
      }}
    />
  ) : (
    <StepForm {...props} first={step ?? ""} />
  );
}
