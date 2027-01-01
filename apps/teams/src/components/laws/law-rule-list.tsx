import { useExtracted } from "next-intl";
import { type LawRule, useLawRules } from "./law-rules";

function RuleRows({ rows }: { rows: readonly LawRule[] }) {
  return (
    <dl className="flex flex-col gap-3.5 text-sm">
      {rows.map(({ name, told }) => (
        <div className="flex flex-col gap-0.5" key={name}>
          <dt className="text-muted-foreground">{name}</dt>
          {told.map(({ condition, text }, index) => (
            <dd className="font-medium" key={`${condition}${text}`}>
              {condition && condition !== told[index - 1]?.condition && (
                <span className="text-muted-foreground block">{condition}</span>
              )}
              <span className="block first-letter:uppercase">{text}</span>
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** Who, by when and what to keep. */
export function LawRuleList(law: Parameters<typeof useLawRules>[0]) {
  const t = useExtracted();
  const { all, groups, notRead } = useLawRules(law);

  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ id, place, rows, who }) => (
        <section className="flex flex-col gap-3" key={id}>
          <h3 className="font-semibold text-balance">
            {place && (
              <span className="text-muted-foreground block text-sm font-medium">{place}</span>
            )}
            {who}
          </h3>
          <RuleRows rows={rows} />
        </section>
      ))}
      <RuleRows rows={all} />
      {notRead && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under what a law asks. {list} are parts of it we haven't read, such as “how long it takes and what happens without it”.",
            message: "We haven’t read yet: {list}.",
            values: { list: notRead },
          })}
        </p>
      )}
    </div>
  );
}
