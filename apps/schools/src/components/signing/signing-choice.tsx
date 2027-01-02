"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type Signing } from "@zoonk/core/schools/places/signing-schema";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { HandIcon } from "lucide-react";
import { createContext, use, useState } from "react";

type Choice = {
  isMath: boolean;
  isOn: boolean;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  signing: Signing;
  switchTo: (isOn: boolean) => void;
};

const ChoiceContext = createContext<Choice | null>(null);

/** Null where nothing signs what's on the page. */
export function useSigningChoice(): Choice | null {
  return use(ChoiceContext);
}

function KnownChoice({ children, signing }: { children: React.ReactNode; signing: Signing }) {
  const saveFailed = useChangeSaveFailed();
  const [isMath, setIsMath] = useState(signing.isMath);
  const [isOn, setIsOn] = useState(signing.isOn);
  const [isOpen, setIsOpen] = useState(false);

  const show = (next: boolean) => {
    setIsOn(next);
    // Whoever turns it on wants it now. On the next page it waits for a press.
    setIsOpen(next);
  };

  const { classSubjectId, personId } = signing;

  const switchTo = async (next: boolean) => {
    show(next);

    const { data: saved } = await safeAsync(() =>
      changeOwnWork("switchSigning", { classSubjectId, isOn: next, personId }),
    );

    if (saved?.status === "ready") {
      setIsMath(saved.data.isMath);
    } else {
      show(!next);
      saveFailed();
    }
  };

  return (
    <ChoiceContext value={{ isMath, isOn, isOpen, setIsOpen, signing, switchTo }}>
      {children}
    </ChoiceContext>
  );
}

/** A student's one choice of having their lessons signed, for the page around it. */
export function SigningChoice({
  children,
  signing,
}: {
  children: React.ReactNode;
  signing: Signing | null;
}) {
  return signing ? <KnownChoice signing={signing}>{children}</KnownChoice> : children;
}

/** In the menu of a lesson, practice and a test. */
export function SigningMenuItem() {
  const choice = useSigningChoice();

  return (
    choice && (
      <DropdownMenuSwitchItem checked={choice.isOn} onCheckedChange={choice.switchTo}>
        <HandIcon aria-hidden="true" />
        <span lang="pt">{choice.signing.name}</span>
      </DropdownMenuSwitchItem>
    )
  );
}

/** For the shared player's menu, which takes it as a slot. */
export function renderSigningMenuItem() {
  return <SigningMenuItem />;
}
