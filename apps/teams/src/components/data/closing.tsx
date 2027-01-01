"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import {
  closeCompanyAction,
  deleteCompanyAction,
  openAgainAction,
} from "@/lib/actions/data-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Input } from "@zoonk/ui/components/input";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { DoorClosedIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

export function CloseCompany({
  company,
  name,
  paysByCard,
}: {
  company: string;
  name: string;
  paysByCard: boolean;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const { change, pending } = useChange();

  const close = t({
    description:
      "A row and a button. Closes a whole company's account with us. {name} is the company, such as Finch Home.",
    message: "Close {name}’s account",
    values: { name },
  });

  return (
    <ListGroup>
      <ListRowButton onClick={() => setOpen(true)}>
        <ListRowIcon>
          <DoorClosedIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle className="wrap-anywhere">{close}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {open && (
        <ConfirmDialog
          action={t("Close the account")}
          busy={pending}
          description={
            paysByCard
              ? t(
                  "Your plan ends today, and your last bill is for the days so far. Nothing new starts, and you can still read and take everything.",
                )
              : t("Nothing new starts, and you can still read and take everything.")
          }
          onClose={() => setOpen(false)}
          onConfirm={() =>
            change(() => closeCompanyAction(company), {
              onReady: () => setOpen(false),
              refusals: {
                contract: t("You have a contract with us. Write to us, and we’ll end it with you."),
              },
            })
          }
          title={t({
            description:
              "Asks before a whole company's account with us closes. {name} is the company, such as Finch Home.",
            message: "Close {name}’s account?",
            values: { name },
          })}
        />
      )}
    </ListGroup>
  );
}

function DeleteEverything({ company, name }: { company: string; name: string }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { change, pending } = useChange();
  const { leave, leaving } = useLeavePage();

  return (
    <>
      <ListRowButton onClick={() => setOpen(true)}>
        <ListRowIcon>
          <Trash2Icon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Delete everything")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {open && (
        <ConfirmDialog
          action={t("Delete everything")}
          busy={pending || leaving}
          description={t({
            description:
              "Before a company deletes all it has. The law may ask it to keep proof of training for years, so it should download it first.",
            message:
              "Courses, people and every proof of training go for good, your people’s certificates too. If a law asks you to keep proof, download it first.",
          })}
          disabled={typed.trim() !== name.trim()}
          onClose={() => setOpen(false)}
          onConfirm={() =>
            change(() => deleteCompanyAction(company, typed), {
              onReady: () => leave("/"),
              refusals: { bill: t("Your last bill isn’t ready yet. Try again tomorrow.") },
            })
          }
          title={t("Delete everything?")}
        >
          <label className="flex flex-col gap-2 text-sm">
            {t({
              description: "Over a field, before deleting a company. {name} is its name.",
              message: "Type “{name}” to delete it",
              values: { name },
            })}
            <Input
              autoComplete="off"
              onChange={(event) => setTyped(event.target.value)}
              value={typed}
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}

export function OpenAgainButton({ company, size }: { company: string; size?: "lg" }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <EnterButton busy={pending} onClick={() => change(() => openAgainAction(company))} size={size}>
      {t("Open it again")}
    </EnterButton>
  );
}

export function ClosedCompany({ company, name }: { company: string; name: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <ListGroup>
      <ListRowButton
        aria-busy={pending || undefined}
        chevron={false}
        onClick={() => change(() => openAgainAction(company))}
      >
        <ListRowIcon>
          <RotateCcwIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Open it again")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      <DeleteEverything company={company} name={name} />
    </ListGroup>
  );
}
