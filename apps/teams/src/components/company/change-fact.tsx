"use client";

import { useChange } from "@/components/use-change";
import { changeCompanyAction } from "@/lib/actions/company-actions";
import { EditFact } from "./fact-sheets";

/** One fact of a company there already is, saved as it's changed. */
export function ChangeFact({
  company,
  ...sheet
}: Pick<React.ComponentProps<typeof EditFact>, "fact" | "facts" | "onClose"> & {
  company: string;
}) {
  const { change, pending } = useChange();

  return (
    <EditFact
      {...sheet}
      busy={pending}
      onSave={(changed) =>
        change(() => changeCompanyAction(company, changed), { onReady: sheet.onClose })
      }
    />
  );
}
