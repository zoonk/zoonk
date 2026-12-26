import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted, useFormatter } from "next-intl";
import { type ToldClaim, useClaims } from "./claim-words";

type Clause = { kind: "notRead" | "says" | "silent" };
type Row = { isRead: boolean; name: string; told: readonly ToldClaim[] };

/** What an owner always hears of, also when the law says nothing. The rest is there once the law says it. */
type Named = Row & { isAlways: boolean };

function pick<One>(claim: readonly One[], places: readonly number[]): One[] {
  return places.flatMap((place) => claim[place] ?? []);
}

function toRow<One extends Clause>({
  clauses,
  isAlways = false,
  name,
  say,
}: {
  clauses: One[];
  isAlways?: boolean;
  name: string;
  say: (clauses: One[]) => ToldClaim[];
}): Named {
  const said = clauses.filter(({ kind }) => kind === "says");
  // Beside what it does say, "the law doesn't say" would only be about somebody else.
  const shown = said.length > 0 ? clauses.filter(({ kind }) => kind !== "silent") : clauses;

  return {
    isAlways: isAlways || said.length > 0,
    isRead: clauses.every(({ kind }) => kind !== "notRead") || said.length > 0,
    name,
    told: say(shown),
  };
}

function useRows({ card, rules }: { card: LawCard; rules: LawRules }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const claims = useClaims(card);

  const groups = rules.groups.flatMap((rule) => {
    const group = card.groups.find(({ id }) => id === rule.id);

    return group
      ? [
          {
            id: group.id,
            rows: [
              toRow({
                clauses: pick(group.first, rule.first),
                isAlways: true,
                name: t({
                  description: "By which day somebody has to take a training a law asks for.",
                  message: "By when",
                }),
                say: claims.first,
              }),
              toRow({
                clauses: pick(group.again, rule.again),
                isAlways: true,
                name: t({
                  description: "How often people take a training a law asks for.",
                  message: "How often",
                }),
                say: claims.again,
              }),
              toRow({
                clauses: pick(group.holds, rule.holds),
                name: t({
                  description: "Beside until when the certificate of a training is good.",
                  message: "Certificate",
                }),
                say: claims.holds,
              }),
              toRow({
                clauses: pick(group.starts, rule.starts),
                name: t({
                  description:
                    "Over what brings a training back before its time, such as a new machine or a mistake somebody saw.",
                  message: "Sooner, if",
                }),
                say: claims.words,
              }),
              toRow({
                clauses: pick(group.lasts, rule.lasts),
                name: t({
                  description: "How long a training a law asks for takes.",
                  message: "How long",
                }),
                say: claims.lasts,
              }),
            ],
            who: readWords(group.who, locale),
          },
        ]
      : [];
  });

  const all = [
    toRow({
      clauses: pick(card.before, rules.before),
      name: t({
        description: "Over what a company needs before it gives a training a law asks for.",
        message: "First",
      }),
      say: claims.words,
    }),
    toRow({
      clauses: pick(card.proof.keeps, rules.keeps),
      isAlways: true,
      name: t({
        description: "Over the papers and records a law wants a company to keep of a training.",
        message: "What to keep",
      }),
      say: claims.keeps,
    }),
    toRow({
      clauses: pick(card.proof.keepFor, rules.keepFor),
      name: t({
        description: "For how long a law wants the record of a training kept.",
        message: "Kept",
      }),
      say: claims.keepFor,
    }),
    toRow({
      clauses: pick(card.online, rules.online),
      name: t({
        description: "Whether a training a law asks for can be given on a screen.",
        message: "On a screen",
      }),
      say: claims.words,
    }),
    toRow({
      clauses: pick(card.cost, rules.cost),
      name: t({
        description: "Over what a company risks when it doesn't give a training a law asks for.",
        message: "Without it",
      }),
      say: claims.words,
    }),
  ];

  return { all, groups };
}

/** Beside the group most people are in, another says only what's its own. */
function listDifferent(rows: readonly Named[], others: readonly Named[]): Named[] {
  const known = new Set(others.map(({ name, told }) => JSON.stringify({ name, told })));
  return rows.filter(({ name, told }) => !known.has(JSON.stringify({ name, told })));
}

function RuleRows({ rows }: { rows: readonly Named[] }) {
  return (
    <dl className="flex flex-col gap-3.5 text-sm">
      {rows
        .filter(({ isAlways }) => isAlways)
        .map(({ name, told }) => (
          <div className="flex flex-col gap-0.5" key={name}>
            <dt className="text-muted-foreground">{name}</dt>
            {told.map(({ condition, text }) => (
              <dd className="font-medium" key={`${condition}${text}`}>
                {condition && <span className="text-muted-foreground block">{condition}</span>}
                <span className="block first-letter:uppercase">{text}</span>
              </dd>
            ))}
          </div>
        ))}
    </dl>
  );
}

/** Who, by when and what to keep. People with dates of their own have rows of their own. */
export function LawRuleList({ card, rules }: { card: LawCard; rules: LawRules }) {
  const t = useExtracted();
  const format = useFormatter();
  const { all, groups } = useRows({ card, rules });

  const unread = [
    ...new Set(
      [...groups.flatMap(({ rows }) => rows), ...all]
        .filter(({ isAlways, isRead }) => !isRead && !isAlways)
        .map(({ name }) => name),
    ),
    ...(card.asksMore.kind === "notRead"
      ? [
          t({
            description:
              "In a list of what we haven't read of a law: whether it asks for anything besides what we list.",
            message: "What else it may ask",
          }),
        ]
      : []),
  ];

  const [first] = groups;

  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ id, rows, who }) => (
        <section className="flex flex-col gap-3" key={id}>
          <h3 className="font-semibold text-balance">{who}</h3>
          <RuleRows rows={id === first?.id ? rows : listDifferent(rows, first?.rows ?? [])} />
        </section>
      ))}
      <RuleRows rows={all} />
      {unread.length > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under what a law asks. {list} are parts of it we haven't read, such as “Certificate, Kept and Without it”.",
            message: "We haven’t read yet: {list}.",
            values: { list: format.list(unread) },
          })}
        </p>
      )}
    </div>
  );
}
