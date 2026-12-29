import { type DomainRecord } from "@zoonk/core/domains/connect";
import { Surface } from "@zoonk/learn/_components/surface";
import { useExtracted } from "next-intl";
import { CopyButton } from "../components/copy-button";

/** One DNS record to add, each part ready to paste where the domain is managed. */
export function RecordCard({ record }: { record: Pick<DomainRecord, "name" | "type" | "value"> }) {
  const t = useExtracted();

  const parts = [
    {
      label: t({ description: "A DNS record's type, such as CNAME.", message: "Type" }),
      value: record.type,
    },
    {
      label: t({
        description: "[item-name] A DNS record's name.",
        id: "itemName",
        message: "Name",
      }),
      value: record.name,
    },
    { label: t({ description: "A DNS record's value.", message: "Value" }), value: record.value },
  ];

  return (
    <Surface className="px-4 py-1 text-sm">
      <dl>
        {parts.map(({ label, value }) => (
          <div className="flex min-h-10 items-center gap-4 py-1.5" key={label}>
            <dt className="text-muted-foreground w-14 shrink-0 sm:w-24">{label}</dt>
            <dd className="min-w-0 flex-1 font-mono wrap-anywhere">{value}</dd>
            <dd>
              <CopyButton label={label} value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </Surface>
  );
}
