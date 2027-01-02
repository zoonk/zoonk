"use client";

import { AdminSheetForm } from "@/components/admin-sheet-form";
import { LabeledField } from "@/components/contracts/labeled-field";
import { TimeZoneField } from "@/components/contracts/time-zone-field";
import { formatCount } from "@/lib/format";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { type SchoolToOpen } from "@zoonk/core/schools/staff/open-customer";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { openSchoolAction } from "./_actions/open-school";
import { FoundSchools, useFoundSchools } from "./found-schools";
import { SchoolNameField, TypedSchoolFields } from "./typed-school";

const COUNTRY_CODE = 2;

/** Who asked to talk, when it opens their schools. */
type SchoolRequest = { id: string; name: string };

function ListedSchoolFields({
  name,
  onName,
  onPick,
  picked,
}: {
  name: string;
  onName: (name: string) => void;
  onPick: (picked: readonly SchoolToOpen[]) => void;
  picked: readonly SchoolToOpen[];
}) {
  const [typed, setTyped] = useState("");
  const { failed, found } = useFoundSchools(typed);

  function toggle(schools: readonly SchoolToOpen[], isOn: boolean) {
    const others = picked.filter(({ id }) => !schools.some((school) => school.id === id));
    onPick(isOn ? [...others, ...schools] : others);
  }

  return (
    <>
      <LabeledField
        label="School or town"
        note={picked.length > 0 ? `${picked.length} picked` : null}
      >
        {(id) => (
          <Input
            autoComplete="off"
            id={id}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              // Enter looks for what was typed and adds nothing.
              if (event.key === "Enter") {
                event.preventDefault();
              }
            }}
            type="search"
            value={typed}
          />
        )}
      </LabeledField>

      {found && found.length > 0 && (
        <FoundSchools found={found} onToggle={toggle} picked={picked} />
      )}
      {found?.length === 0 && (
        <p className="text-muted-foreground text-sm">In no official list we have.</p>
      )}
      {failed && <p className="text-destructive-text text-sm">Couldn’t look. Type again.</p>}

      {picked.map(({ id }) => (
        <input key={id} name="officialSchoolId" type="hidden" value={id} />
      ))}

      {picked.length > 1 && (
        <SchoolNameField label="Name of the network" name={name} onName={onName} />
      )}
    </>
  );
}

function AddSchoolForm({
  onAdded,
  request,
}: {
  onAdded: (schoolId: string) => void;
  request?: SchoolRequest;
}) {
  const [picked, setPicked] = useState<readonly SchoolToOpen[]>([]);
  const [name, setName] = useState(request?.name ?? "");
  const [country, setCountry] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [first] = picked;
  const place = isTyping ? country : (first?.place.slice(0, COUNTRY_CODE) ?? "");
  const count = isTyping ? 1 : picked.length;

  const [state, formAction, isAdding] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const { error, schoolId } = await submitWithPasskey(openSchoolAction, formData);

      if (schoolId) {
        onAdded(schoolId);
      }

      return { error, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, submissionId: 0 },
    report: "inline",
  });

  return (
    <AdminSheetForm
      className="flex flex-col gap-5 pt-3"
      disabled={count === 0}
      isSending={isAdding}
      onSend={formAction}
      problem={state.error}
      submissionId={state.submissionId}
      submit={count > 1 ? `Add ${formatCount(count, "school")}` : "Add the school"}
    >
      {request && <input name="requestId" type="hidden" value={request.id} />}

      {isTyping ? (
        <TypedSchoolFields country={country} name={name} onCountry={setCountry} onName={setName} />
      ) : (
        <ListedSchoolFields name={name} onName={setName} onPick={setPicked} picked={picked} />
      )}

      {place && (
        <TimeZoneField
          country={place}
          key={place}
          suggested={isTyping ? null : (first?.timeZone ?? null)}
        />
      )}

      <Button
        className="self-start"
        onClick={() => setIsTyping(!isTyping)}
        size="sm"
        variant="outline"
      >
        {isTyping ? "Look in the official lists" : "It isn’t in a list"}
      </Button>
    </AdminSheetForm>
  );
}

/** From the official lists, as a principal would: one school, or a whole town at once. */
export function AddSchoolButton({ request }: { request?: SchoolRequest }) {
  const [open, setOpen] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);
  const router = useRouter();

  return (
    <Drawer
      onOpenChange={setOpen}
      // A sheet still closing when the page changes stays over the next one.
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen && addedId) {
          router.push(`/schools/${addedId}?give=1`);
        }
      }}
      open={open}
    >
      <DrawerTrigger
        render={
          <Button icon={<PlusIcon aria-hidden="true" />} size="bar">
            {request ? "Add their schools" : "Add a school"}
          </Button>
        }
      />

      <DrawerPopup>
        <DrawerHeader closeLabel="Close">
          <DrawerTitle>{request ? "Add their schools" : "Add a school"}</DrawerTitle>
        </DrawerHeader>

        <AddSchoolForm
          onAdded={(schoolId) => {
            setAddedId(schoolId);
            setOpen(false);
          }}
          request={request}
        />
      </DrawerPopup>
    </Drawer>
  );
}
