import { AdminJson } from "@/components/admin-json";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";

/** Only a company proposes these, and it reviews them itself; staff meet one in a company's history. */
export type CompanyChange = Extract<
  StoredChange,
  | {
      op:
        | "archive"
        | "create"
        | "forget"
        | "leaveFindings"
        | "moveToRelease"
        | "putBack"
        | "remove"
        | "rewrite"
        | "takeFindings";
    }
  | { state: unknown }
>;

const COMPANY_OPS: ReadonlySet<string> = new Set([
  "archive",
  "create",
  "forget",
  "leaveFindings",
  "moveToRelease",
  "putBack",
  "remove",
  "rewrite",
  "takeFindings",
]);

export function isCompanyChange(change: StoredChange): change is CompanyChange {
  return COMPANY_OPS.has(change.op) || "state" in change;
}

export function CompanyRowChange({ change }: { change: CompanyChange }) {
  if (change.op === "create") {
    return <AdminJson label="Added" value={change.row} />;
  }

  if (change.op === "remove") {
    return <AdminJson label="Removed" value={change.row} />;
  }

  if (change.op === "putBack") {
    return <AdminJson label="Put back" value={change.row} />;
  }

  if (change.op === "forget") {
    return <p className="text-sm">Deletes our AI’s explanations here of answers people typed.</p>;
  }

  if (change.op === "moveToRelease") {
    return <p className="text-sm">Moves this course to {change.comparison.release}.</p>;
  }

  if (change.op === "takeFindings" || change.op === "leaveFindings") {
    const keys = new Set(change.products.map((product) => product.key));

    return (
      <AdminJson
        label={change.op === "takeFindings" ? "Added from the website" : "Taken off the page again"}
        value={change.findings.products.filter((product) => keys.has(product.key))}
      />
    );
  }

  if (change.op === "rewrite") {
    return <p className="text-sm">Writes this lesson again. {change.why}</p>;
  }

  return (
    <p className="text-sm">
      {change.op === "archive"
        ? "Takes this out of the company’s page and lists."
        : "Puts this back where the company had it."}
    </p>
  );
}
