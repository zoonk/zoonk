import { type CompanyMonth } from "@zoonk/core/brands/billing/bill-contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LimitSetting } from "./limit-setting";

/** A full month: who pays for new lessons now, what waits, and the way to go on. */
export function LimitReached({
  limitCents,
  waiting,
}: Pick<CompanyMonth, "limitCents" | "waiting">) {
  const t = useExtracted();

  const rows = [
    { count: waiting.changes, label: t("Changes waiting for new pictures or audio") },
    { count: waiting.lessons, label: t("Lessons waiting to be rewritten") },
  ].filter((row) => row.count > 0);

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />
          {t("Monthly limit reached")}
        </h2>
        <p className="text-sm">
          {t(
            "New lessons use each learner’s own Zoonk plan until you raise the limit or your next billing month starts.",
          )}
        </p>
      </div>
      {rows.length > 0 && (
        <ListGroup>
          {rows.map(({ count, label }) => (
            <ListRow key={label}>
              <ListRowContent>
                <ListRowTitle>{label}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{count}</ListRowTrailing>
            </ListRow>
          ))}
        </ListGroup>
      )}
      <LimitSetting isReached limitCents={limitCents} />
    </section>
  );
}
