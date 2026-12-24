"use client";

import { type GiveChoices, openGiveAction } from "@/components/give/give-actions";
import { GiveWho } from "@/components/give/give-who";
import { type Draft } from "@/components/give/giving";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { givePathAction } from "@/lib/actions/path-actions";
import { toIsoDay } from "@/lib/days";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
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
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { usePathRefusals } from "./row-words";

type Named = { id: string; name: string };
type Who = Pick<Draft, "everyone" | "groupIds">;

type Props = {
  company: string;
  onClose: () => void;
  path: { id: string; title: string };
  /** One of the two, picked where the sheet was opened from. */
  group?: Named;
  person?: Named;
  today: Date;
};

function useGive({ company, onClose, path }: Pick<Props, "company" | "onClose" | "path">) {
  const t = useExtracted();
  const refusals = usePathRefusals();
  const { change, pending } = useChange();

  return {
    give: (
      to: Parameters<typeof givePathAction>[1] extends infer Sent
        ? Sent extends { to: infer To }
          ? To
          : never
        : never,
    ) =>
      change(() => givePathAction(company, { pathId: path.id, to }), {
        onReady: () => {
          showSuccessToast(
            t({
              description: "A toast: somebody gave a new person's first month.",
              message: "It’s given",
            }),
          );

          onClose();
        },
        refusals,
      }),
    pending,
  };
}

/** One person, from a day. */
function ForPerson({
  onBack,
  person,
  today,
  ...props
}: Omit<Props, "group" | "person"> & { onBack?: () => void; person: Named }) {
  const t = useExtracted();
  const id = useId();
  const first = toIsoDay(today);
  const [day, setDay] = useState(first);
  const { give, pending } = useGive(props);

  return (
    <>
      <DrawerContent className="flex flex-col gap-6">
        <div className="flex items-center gap-3 text-sm font-medium">
          <PersonAvatar person={person} size="default" />
          {person.name}
        </div>
        <Field>
          <FieldLabel htmlFor={id}>
            {t({
              description: "Label over the day somebody's first month starts.",
              message: "It starts on",
            })}
          </FieldLabel>
          <Input
            className="w-44"
            id={id}
            min={first}
            onChange={({ target }) => target.value && setDay(target.value)}
            type="date"
            value={day}
          />
        </Field>
      </DrawerContent>
      <DrawerFooter>
        {onBack && (
          <Button disabled={pending} onClick={onBack} size="lg" variant="outline">
            {t("Back")}
          </Button>
        )}
        <EnterButton
          busy={pending}
          className="flex-1"
          onClick={() => give({ day, kind: "person", personId: person.id })}
          size="lg"
        >
          {t({
            description: "[button] Gives a course to whoever joins later.",
            message: "Give it",
          })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** Whoever comes into the team the sheet was opened from. */
function ForGroup({
  group,
  ...props
}: Omit<Props, "group" | "person" | "today"> & { group: Named }) {
  const t = useExtracted();
  const { give, pending } = useGive(props);

  return (
    <>
      <DrawerContent>
        <p>
          {t({
            description:
              "In a sheet that gives a first month to a team. Nobody who is there already gets it. {name} is the team.",
            message: "Whoever joins {name} from now on gets it, starting the day they join.",
            values: { name: group.name },
          })}
        </p>
      </DrawerContent>
      <DrawerFooter>
        <EnterButton
          busy={pending}
          className="flex-1"
          onClick={() => give({ groupIds: [group.id], kind: "groups" })}
          size="lg"
        >
          {t({
            description: "[button] Gives a course to whoever joins later.",
            message: "Give it",
          })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** Whoever comes in from now on, at the company or in some of its teams. */
function ForWhoeverJoins({
  onPerson,
  targets,
  ...props
}: Omit<Props, "group" | "person" | "today"> & {
  onPerson: () => void;
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();
  const [who, setWho] = useState<Who>({ everyone: false, groupIds: [] });
  const { give, pending } = useGive(props);

  return (
    <>
      <DrawerContent className="flex flex-col gap-6">
        <GiveWho
          draft={who}
          from={{}}
          label={t({
            description:
              "Label over the teams whose new people get a first month, the day they join.",
            message: "Whoever joins",
          })}
          onChange={(next) => setWho({ ...who, ...next })}
          targets={targets}
        />
        <ListGroup>
          <ListRowButton onClick={onPerson}>
            <ListRowIcon>
              <UserIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "Row: gives a first month to one person, from a day somebody picks.",
                  message: "One person, from a day",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        </ListGroup>
      </DrawerContent>
      <DrawerFooter>
        <EnterButton
          busy={pending}
          className="flex-1"
          disabled={!who.everyone && who.groupIds.length === 0}
          onClick={() =>
            give(
              who.everyone ? { kind: "everyone" } : { groupIds: [...who.groupIds], kind: "groups" },
            )
          }
          size="lg"
        >
          {t({
            description: "[button] Gives a course to whoever joins later.",
            message: "Give it",
          })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** Who gets a first month: whoever joins from now on, or one person from a day. */
export function GiveMonthSheet({
  group,
  person,
  targets,
  today,
  ...props
}: Props & {
  /** Null while they're read. */
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState<Named | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const one = person ?? picked;

  if (isPicking) {
    return (
      <PersonPicker
        busy={false}
        company={props.company}
        onClose={() => setIsPicking(false)}
        onPick={(found) => {
          setPicked(found);
          setIsPicking(false);
        }}
        title={t({
          description: "Title of a sheet that picks one person of a company by name.",
          message: "Pick somebody",
        })}
      />
    );
  }

  return (
    <Drawer onOpenChange={(open) => !open && props.onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{props.path.title}</DrawerTitle>
        </SheetHeader>
        {one && (
          <ForPerson
            {...props}
            onBack={person ? undefined : () => setPicked(null)}
            person={one}
            today={today}
          />
        )}
        {group && <ForGroup {...props} group={group} />}
        {!one && !group && (
          <ForWhoeverJoins {...props} onPerson={() => setIsPicking(true)} targets={targets} />
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/** The month's main action, on its own page. */
export function GiveMonth(props: Omit<Props, "onClose" | "person">) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [targets, setTargets] = useState<GiveChoices["targets"] | null>(null);

  const open = async () => {
    setIsOpen(true);
    const { data: answer } = await safeAsync(() => openGiveAction({ company: props.company }));

    if (answer?.status === "ready") {
      setTargets(answer.data.targets);
      return;
    }

    setIsOpen(false);
    showErrorToast(t("Something went wrong. Try again."));
  };

  return (
    <>
      <EnterButton onClick={open}>
        {t({ description: "[button] Gives a course to whoever joins later.", message: "Give it" })}
      </EnterButton>
      {isOpen && <GiveMonthSheet {...props} onClose={() => setIsOpen(false)} targets={targets} />}
    </>
  );
}
