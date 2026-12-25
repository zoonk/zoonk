import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { AdminSection } from "./admin-section";
import { DetailField, DetailFields } from "./detail-field";

const RUN_ID_PREFIX_LENGTH = 8;

type ProvenanceValue = {
  generatedAt?: Date | null;
  model: string | null;
  promptVersion: string | null;
  runId?: string | null;
};

export function ProvenanceLine({ provenance }: { provenance: ProvenanceValue }) {
  if (!provenance.model) {
    return <span className="text-muted-foreground text-xs">—</span>;
  }

  return (
    <span className="flex flex-col gap-0.5 text-xs">
      <span className="font-mono">{provenance.model}</span>
      <span className="text-muted-foreground font-mono">
        <FactSegments
          facts={[provenance.promptVersion, provenance.runId?.slice(0, RUN_ID_PREFIX_LENGTH)]}
        />
      </span>
    </span>
  );
}

export async function ProvenanceFields({ provenance }: { provenance: ProvenanceValue }) {
  const timeZone = await getAdminTimeZone();

  const ids = [
    { label: "Model", value: provenance.model },
    { label: "Prompt version", value: provenance.promptVersion },
    { label: "Run", value: provenance.runId },
  ];

  return (
    <DetailFields>
      {ids.map((field) => (
        <DetailField key={field.label} label={field.label}>
          {field.value ?? "—"}
        </DetailField>
      ))}
      <DetailField label="Generated">
        {formatDateTime(provenance.generatedAt, { timeZone })}
      </DetailField>
    </DetailFields>
  );
}

export function WrittenBySection({
  provenance,
  title,
}: {
  provenance: ProvenanceValue;
  title: string;
}) {
  return (
    <AdminSection title={title}>
      <ProvenanceFields provenance={provenance} />
    </AdminSection>
  );
}
