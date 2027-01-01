import { normalizeString } from "@zoonk/utils/string";
import { type TransactionClient, eq, tables } from "../../index";
import { type Localized, SEED_LANGUAGES, type SeedLanguage, t } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";

/** The page's main language, which its other one is a translation of. */
const MAIN = "en";

type AcademyCourse = { lessons: Localized[]; line: Localized; title: Localized; topic?: Topic };

/** What the page groups its courses by, in its order. */
const TOPICS = [
  { key: "paid", name: t("Getting paid", "Receber em dia") },
  { key: "money", name: t("Steady money", "Dinheiro todo mês") },
  { key: "prices", name: t("Prices", "Preços") },
] as const;

type Topic = (typeof TOPICS)[number]["key"];

/** What people do with the product, in its page's order. */
const USES: { line: Localized; title: Localized; topic: Topic | null }[] = [
  {
    line: t(
      "It reminds your customer before the invoice is due.",
      "Ele lembra seu cliente antes de a fatura vencer.",
    ),
    title: t("Get paid on time", "Receber em dia"),
    topic: "paid",
  },
  {
    line: t(
      "See what each month left, before you spend it.",
      "Veja quanto sobrou de cada mês antes de gastar.",
    ),
    title: t("Keep money for slow months", "Guardar para os meses fracos"),
    topic: "money",
  },
  {
    line: t("Send the year’s invoices in one file.", "Mande as faturas do ano em um arquivo só."),
    title: t("Hand it all to an accountant", "Entregar tudo para o contador"),
    topic: null,
  },
];

/** The course whose lessons are written, which leads the page. */
const LEAD: AcademyCourse = {
  lessons: [
    t("Put a day on it", "Coloque um dia"),
    t("Send it the same day", "Envie no mesmo dia"),
    t("Remind them early", "Lembre antes"),
  ],
  line: t(
    "Most late payers forgot. One note before the day beats three after.",
    "Quem atrasa quase sempre esqueceu. Um lembrete antes vale mais que três depois.",
  ),
  title: t("Get paid on time", "Receba em dia"),
  topic: "paid",
};

const IDEAS: AcademyCourse[] = [
  {
    lessons: [
      t("Pick your share", "Escolha sua parte"),
      t("Open a second account", "Abra uma segunda conta"),
      t("Move it the same day", "Transfira no mesmo dia"),
      t("Check it in spring", "Confira antes de declarar"),
    ],
    line: t(
      "Move a share of each payment the day it lands.",
      "Separe uma parte de cada pagamento no dia em que ele cai.",
    ),
    title: t("Set aside tax before you spend it", "Separe o imposto antes de gastar"),
    topic: "money",
  },
  {
    lessons: [
      t("Choose the date", "Escolha a data"),
      t("Write two sentences", "Escreva duas frases"),
      t("Answer the first no", "Responda ao primeiro não"),
      t("Send the new price", "Envie o novo preço"),
    ],
    line: t(
      "Tell customers the new price and the date. Reasons invite a debate.",
      "Diga o novo preço e a data. Explicar demais abre discussão.",
    ),
    title: t("Raise your price without the speech", "Aumente seu preço sem discurso"),
    topic: "prices",
  },
  {
    lessons: [
      t("Name what’s included", "Diga o que está incluído"),
      t("Spot the extra work", "Perceba o trabalho extra"),
      t("Price it on the spot", "Dê o preço na hora"),
      t("Put it in writing", "Coloque por escrito"),
    ],
    line: t(
      "Name what’s outside the price before you start.",
      "Diga o que fica fora do preço antes de começar.",
    ),
    title: t("The job that grew while you worked", "O trabalho que cresceu no caminho"),
    topic: "prices",
  },
  {
    lessons: [
      t("Find your average month", "Descubra seu mês médio"),
      t("Pay yourself that", "Pague esse valor a você"),
      t("Save the good months", "Guarde nos meses bons"),
      t("Plan the slow ones", "Planeje os meses fracos"),
    ],
    line: t(
      "Pay yourself the same amount each month from what the good ones left.",
      "Pague a você o mesmo valor todo mês, com o que os meses bons deixaram.",
    ),
    title: t("A slow month doesn’t have to hurt", "Um mês fraco não precisa doer"),
    topic: "money",
  },
];

const HOW_TO: AcademyCourse[] = [
  {
    lessons: [
      t("Start from a finished job", "Comece de um trabalho pronto"),
      t("Check the lines", "Confira os itens"),
      t("Send it", "Envie"),
      t("See when it’s opened", "Veja quando foi aberta"),
    ],
    line: t(
      "Start from a finished job, so the lines are already written.",
      "Comece de um trabalho pronto, que já traz os itens escritos.",
    ),
    title: t("Send your first invoice from your phone", "Envie sua primeira fatura pelo celular"),
  },
  {
    lessons: [
      t("Turn reminders on", "Ative os lembretes"),
      t("Pick the days", "Escolha os dias"),
      t("Change the words", "Mude o texto"),
      t("Stop one that isn’t needed", "Pare um que não precisa"),
    ],
    line: t(
      "Two reminders are enough. The third should be a call.",
      "Dois lembretes bastam. O terceiro deve ser uma ligação.",
    ),
    title: t("Let it remind your customer for you", "Deixe que ele lembre seu cliente"),
  },
  {
    lessons: [
      t("Sort by oldest", "Ordene pelas mais antigas"),
      t("Read one customer’s history", "Leia o histórico de um cliente"),
      t("Send one reminder", "Envie um lembrete"),
      t("Mark it paid", "Marque como paga"),
    ],
    line: t(
      "Sort by oldest. The newest ones usually sort themselves out.",
      "Ordene pelas mais antigas. As novas costumam se resolver sozinhas.",
    ),
    title: t("See who still owes you", "Veja quem ainda deve"),
  },
];

/** What a course's row on the page says in one language. */
function wordsIn({ lessons, line }: AcademyCourse, language: SeedLanguage) {
  return {
    language,
    line: line.in(language),
    plan: lessons.map((lesson) => ({ does: null, title: lesson.in(language) })),
  };
}

export async function writeAcademy({
  companyId,
  leadId,
  organizationId,
  db,
  productId,
}: {
  companyId: (row: string) => string;
  leadId: string;
  organizationId: string;
  db: TransactionClient;
  productId: string;
}): Promise<void> {
  const topicId = (topic: Topic) => companyId(`topic:${topic}`);

  await Promise.all(
    TOPICS.map(async ({ key, name }, position) => {
      const id = topicId(key);

      await db
        .insert(tables.brandTopics)
        .values({ id, organizationId, position })
        .onConflictDoUpdate({ set: { position }, target: tables.brandTopics.id });

      await Promise.all(
        SEED_LANGUAGES.map((language) =>
          db
            .insert(tables.brandTopicWords)
            .values({ language, name: name.in(language), topicId: id })
            .onConflictDoUpdate({
              set: { name: name.in(language) },
              target: [tables.brandTopicWords.topicId, tables.brandTopicWords.language],
            }),
        ),
      );
    }),
  );

  await Promise.all(
    USES.map(async ({ line, title, topic }, position) => {
      const id = companyId(`use:${title.in(MAIN)}`);
      const use = { position, productId, topicId: topic && topicId(topic) };

      await db
        .insert(tables.productUses)
        .values({ ...use, id })
        .onConflictDoUpdate({ set: use, target: tables.productUses.id });

      await Promise.all(
        SEED_LANGUAGES.map((language) => {
          const words = { line: line.in(language), title: title.in(language) };

          return db
            .insert(tables.productUseWords)
            .values({ ...words, language, useId: id })
            .onConflictDoUpdate({
              set: words,
              target: [tables.productUseWords.useId, tables.productUseWords.language],
            });
        }),
      );
    }),
  );

  await db
    .update(tables.courses)
    .set({ brandTopicId: topicId("paid") })
    .where(eq(tables.courses.id, leadId));

  const lead = { ...wordsIn(LEAD, MAIN), kind: "idea" as const, position: 0, productId };

  await db
    .insert(tables.academyCourses)
    .values({ ...lead, courseId: leadId })
    .onConflictDoUpdate({ set: lead, target: tables.academyCourses.courseId });

  /** A course nobody started yet: its lessons are only listed. */
  async function writeListed(
    listed: AcademyCourse,
    {
      language,
      ...place
    }: { language: SeedLanguage } & (
      | { kind: "howTo" | "idea"; position: number; productId: string }
      | { originalId: string }
    ),
  ): Promise<string> {
    const title = listed.title.in(language);
    const id = companyId(`academy:${title}`);
    const row = { ...wordsIn(listed, language), ...place };

    const course = {
      brandTopicId: listed.topic ? topicId(listed.topic) : null,
      description: row.line,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      outlineStatus: "pending" as const,
      slug: normalizeString(title).replaceAll(" ", "-"),
      title,
      ...SEED_PROVENANCE,
    };

    await db
      .insert(tables.courses)
      .values({ ...course, id })
      .onConflictDoUpdate({ set: course, target: tables.courses.id });

    await db
      .insert(tables.academyCourses)
      .values({ ...row, courseId: id })
      .onConflictDoUpdate({ set: row, target: tables.academyCourses.courseId });

    return id;
  }

  const listed = [
    ...IDEAS.map((course, index) => ({ course, kind: "idea" as const, position: index + 1 })),
    ...HOW_TO.map((course, position) => ({ course, kind: "howTo" as const, position })),
  ];

  await writeListed(LEAD, { language: "pt", originalId: leadId });

  await Promise.all(
    listed.map(async ({ course, kind, position }) => {
      const originalId = await writeListed(course, { kind, language: MAIN, position, productId });
      await writeListed(course, { language: "pt", originalId });
    }),
  );
}
