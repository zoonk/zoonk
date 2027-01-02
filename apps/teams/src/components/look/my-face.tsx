"use client";

import { useChange } from "@/components/use-change";
import { pickFaceAction } from "@/lib/actions/company-actions";
import { type MyCompanies, type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { type DrawnFace } from "@zoonk/core/teams/people/person-look-contract";
import { useState } from "react";
import { FacePicker } from "./face-picker";

/** Somebody's own picture at their company, saved as they press it. A press that can't be saved goes back. */
export function MyFace({
  account,
  className,
  company: { address, drawnFace, personId, personName },
}: {
  account: Pick<MyCompanies["account"], "image">;
  className?: string;
  company: Pick<MyCompany, "address" | "drawnFace" | "personId" | "personName">;
}) {
  const { save } = useChange();
  const [picked, setPicked] = useState(drawnFace);

  const pick = async (face: DrawnFace | null) => {
    const before = picked;
    setPicked(face);

    if (!(await save(() => pickFaceAction(address, { face })))) {
      setPicked((now) => (now === face ? before : now));
    }
  };

  return (
    <FacePicker
      className={className}
      onPick={(face) => void pick(face)}
      person={{ id: personId, image: account.image, name: personName }}
      picked={picked}
    />
  );
}
