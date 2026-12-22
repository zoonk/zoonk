import { useExtracted } from "next-intl";

/** Beside a course or lesson with a change to approve. */
export function WaitingDot() {
  const t = useExtracted();

  return (
    <span
      aria-label={t("A change is waiting")}
      className="bg-warning ms-2 inline-block size-2 rounded-full align-middle"
      role="img"
    />
  );
}
