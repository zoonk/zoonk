"use client";

import { LabeledField } from "@/components/contracts/labeled-field";
import { formatCount } from "@/lib/format";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { type InvitedLeader } from "@zoonk/core/schools/staff/invite-leaders";
import { type CardSchool, PrintCards } from "@zoonk/print/print-cards";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Input } from "@zoonk/ui/components/input";
import { PrinterIcon } from "lucide-react";
import { createContext, startTransition, useContext, useState } from "react";
import { inviteLeadersAction } from "./_actions/invite-leaders";
import { InvitedList } from "./invited-list";

/** One place, and who we'd invite to run it, as far as we know. */
export type ToInvite = { email: string; name: string; place: { id: string; name: string } };

type OpenInvite = (people: readonly ToInvite[]) => void;

const OpenInviteSheet = createContext<OpenInvite | undefined>(undefined);

export function InviteButton({
  children,
  people,
  ...button
}: { people: readonly ToInvite[] } & Pick<
  React.ComponentProps<typeof Button>,
  "children" | "size" | "variant"
>) {
  const open = useContext(OpenInviteSheet);

  return (
    <Button {...button} onClick={() => open?.(people)}>
      {children}
    </Button>
  );
}

type FieldsProps = { onChange: (change: Partial<ToInvite>) => void; person: ToInvite };

function OnePerson({ onChange, person: { email, name } }: FieldsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <LabeledField label="Name">
        {(id) => (
          <Input
            autoComplete="off"
            id={id}
            onChange={(event) => onChange({ name: event.target.value })}
            required
            value={name}
          />
        )}
      </LabeledField>
      <LabeledField label="Email">
        {(id) => (
          <Input
            autoComplete="off"
            id={id}
            onChange={(event) => onChange({ email: event.target.value })}
            placeholder="None to print a code"
            type="email"
            value={email}
          />
        )}
      </LabeledField>
    </div>
  );
}

/** A town's schools under each other, a line each. One left empty waits for another day. */
function PersonRow({ onChange, person: { email, name, place } }: FieldsProps) {
  return (
    <fieldset className="grid grid-cols-2 items-center gap-x-3 gap-y-1.5 sm:grid-cols-[1fr_1fr_1fr]">
      <legend className="contents">
        <span className="col-span-2 truncate text-sm font-medium sm:col-span-1">{place.name}</span>
      </legend>
      <Input
        aria-label="Name"
        autoComplete="off"
        onChange={(event) => onChange({ name: event.target.value })}
        placeholder="Name"
        required={email !== ""}
        value={name}
      />
      <Input
        aria-label="Email"
        autoComplete="off"
        onChange={(event) => onChange({ email: event.target.value })}
        placeholder="Email, or none"
        type="email"
        value={email}
      />
    </fieldset>
  );
}

function InviteForm({
  onInvited,
  people: known,
}: {
  onInvited: (invited: InvitedLeader[]) => void;
  people: readonly ToInvite[];
}) {
  const [people, setPeople] = useState(known);
  const named = people.filter(({ name }) => name.trim() !== "");

  const [state, formAction, isSending] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const { error, invited } = await submitWithPasskey(inviteLeadersAction, formData);

      if (!error) {
        onInvited(invited);
      }

      return { error, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, submissionId: 0 },
    report: "inline",
  });

  const sent = named.map(({ email, name, place }) => ({
    email: email.trim() || null,
    name: name.trim(),
    schoolId: place.id,
  }));

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
    >
      <input name="people" type="hidden" value={JSON.stringify(sent)} />
      <DrawerContent className="flex flex-col gap-4 pt-3">
        {people.map((person, index) => {
          const Fields = people.length > 1 ? PersonRow : OnePerson;

          return (
            <Fields
              key={person.place.id}
              onChange={(change) =>
                setPeople(people.map((one, at) => (at === index ? { ...one, ...change } : one)))
              }
              person={person}
            />
          );
        })}
      </DrawerContent>
      <DrawerFooter
        note={
          <p aria-live="polite" className="text-destructive-text min-h-5 text-sm">
            {state.error}
          </p>
        }
      >
        <DrawerClose
          render={
            <Button size="lg" variant="outline">
              Cancel
            </Button>
          }
        />
        <EnterButton busy={isSending} disabled={named.length === 0} type="submit">
          {people.length > 1 && named.length > 0
            ? `Invite ${formatCount(named.length, "person", "people")}`
            : "Invite"}
        </EnterButton>
      </DrawerFooter>
    </form>
  );
}

function Invited({ invited, onPrint }: { invited: readonly InvitedLeader[]; onPrint: () => void }) {
  return (
    <>
      <DrawerContent className="pt-1">
        <InvitedList invited={invited} />
      </DrawerContent>
      <DrawerFooter>
        <Button
          icon={<PrinterIcon aria-hidden="true" />}
          onClick={onPrint}
          size="lg"
          variant="outline"
        >
          Print
        </Button>
        <DrawerClose render={<Button size="lg">Done</Button>} />
      </DrawerFooter>
    </>
  );
}

/** The one form that invites who runs a school, for one place or for all of a town's. */
export function InviteSheet({
  children,
  school,
}: {
  children: React.ReactNode;
  school: CardSchool;
}) {
  const [people, setPeople] = useState<readonly ToInvite[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [invited, setInvited] = useState<InvitedLeader[] | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [only] = people.length === 1 ? people : [];

  return (
    <OpenInviteSheet
      value={(next) => {
        setPeople(next);
        setInvited(null);
        setIsOpen(true);
      }}
    >
      {children}

      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup className="sm:max-w-2xl">
          <DrawerHeader closeLabel="Close">
            <DrawerTitle>
              {invited ? "Invited" : `Who runs ${only ? only.place.name : "each school"}?`}
            </DrawerTitle>
            <DrawerDescription>
              {invited
                ? "A code works once, for 14 days."
                : "They open everything there, and invite the rest."}
            </DrawerDescription>
          </DrawerHeader>
          {invited ? (
            <Invited invited={invited} onPrint={() => setIsPrinting(true)} />
          ) : (
            <InviteForm
              key={people.map(({ place }) => place.id).join(" ")}
              onInvited={setInvited}
              people={people}
            />
          )}
        </DrawerPopup>
      </Drawer>

      {isPrinting && invited && (
        <PrintCards
          cards={invited.map(({ code, name, scans, school: place }) => ({
            code: showCode(code),
            detail: place.name === school.name ? undefined : place.name,
            name,
            scans,
          }))}
          language="en"
          onDone={() => setIsPrinting(false)}
          school={school}
          title={school.name}
        />
      )}
    </OpenInviteSheet>
  );
}
