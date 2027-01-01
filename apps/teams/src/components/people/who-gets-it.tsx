import { FaceStack } from "@zoonk/learn/_components/person-face";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { useExtracted, useFormatter } from "next-intl";
import { useNames } from "./use-names";

const FEW = 6;

/** Whom a message goes to, by name, before it's sent. */
export function WhoGetsIt({ people }: { people: readonly { id: string; name: string }[] }) {
  const t = useExtracted();
  const format = useFormatter();
  const toNames = useNames();
  const names = people.map(({ name }) => name);

  const faces = <FaceStack count={people.length} isNamed people={people} size={32} />;

  if (people.length <= FEW) {
    return (
      <div className="flex items-center gap-3 text-sm">
        {faces}
        <span className="min-w-0">{format.list(names)}</span>
      </div>
    );
  }

  return (
    <Disclosure
      className="-my-4"
      summary={
        <span className="flex items-center gap-3 text-sm font-normal">
          {faces}
          <span className="min-w-0">{toNames(names)}</span>
        </span>
      }
    >
      <p
        aria-label={t({
          description: "Names a list of everybody a message goes to.",
          message: "Everybody who gets it",
        })}
        className="text-muted-foreground max-h-48 overflow-y-auto text-sm"
        role="group"
      >
        {names.join(", ")}
      </p>
    </Disclosure>
  );
}
