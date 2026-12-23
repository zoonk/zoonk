import { type MistakeRule } from "@zoonk/core/language/patterns/pattern-contract";
import { ListGroup } from "../_components/list-group";

function ContrastLabel({ label }: { label: string }) {
  const [head, ...rest] = label.split(" + ");

  return (
    <span className="text-balance" data-slot="list-row-title">
      <span className="font-semibold">{head}</span>
      {rest.length > 0 && <span className="text-muted-foreground">{` + ${rest.join(" + ")}`}</span>}
    </span>
  );
}

/** A rule's forms, each over an example. */
export function RuleContrast({ contrast }: Pick<MistakeRule, "contrast">) {
  if (contrast.length === 0) {
    return null;
  }

  return (
    <ListGroup as="ul">
      {contrast.map((row) => (
        <li className="flex flex-col gap-1 py-2.5 text-sm wrap-anywhere" key={row.label}>
          <ContrastLabel label={row.label} />
          <span className="text-muted-foreground">{row.example}</span>
        </li>
      ))}
    </ListGroup>
  );
}
