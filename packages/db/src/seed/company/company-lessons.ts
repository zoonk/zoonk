import { normalizeString } from "@zoonk/utils/string";
import { type TransactionClient, tables } from "../../index";
import {
  type Localized,
  type LocalizedObject,
  SEED_LANGUAGES,
  type SeedLanguage,
  localizeObject,
  t,
} from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import {
  depositInvoice,
  dueChoices,
  finishedJob,
  invoiceDraft,
  invoiceSent,
  lateInvoice,
  openInvoices,
  paidInvoices,
  reminder,
} from "./invoice-screens";

/** The company's own, as `COMPANY_WRITER` in core, so its team can change a lesson that shows one. */
const OWN_PICTURE = { ...SEED_PROVENANCE, model: "company" };

const MAIN = "en";

type Picture = ReturnType<typeof reminder>;

type Screen = {
  alt?: Localized;
  content: LocalizedObject;
  kind?: "explanation" | "hook";
  picture?: Picture;
};

type PageLesson = { screens: Screen[]; title: Localized };

/** `from` is the key of a lesson that stands on the page by itself too. */
type PageChapter = { lessons: (PageLesson | { from: string })[]; title: Localized };

type PageCourse = {
  chapters: PageChapter[];
  /** A thin icon's name, since its first screen is a screenshot. */
  icon: string;
  key: string;
  kind: "howTo" | "why";
  /** What people do in a course. A lesson by itself has none. */
  line?: Localized;
  /** What they need before it. */
  needs?: Localized;
  title: Localized;
};

/** A lesson by itself is a course of one, and all three go by its name. */
function alone({
  screens,
  title,
  ...course
}: Omit<PageCourse, "chapters" | "line"> & Pick<PageLesson, "screens">): PageCourse {
  return { ...course, chapters: [{ lessons: [{ screens, title }], title }], title };
}

const SENT = t("An invoice for €480, sent and opened", "Uma fatura de €480, enviada e aberta");

const NOTE = t(
  "The reminder is on, with the note a customer gets under it",
  "O lembrete está ligado, com o recado que o cliente recebe embaixo",
);

const ALL_PAID = t("Five invoices, all paid", "Cinco faturas, todas pagas");

const buttonAt = (y: number) => ({ height: 56 / 720, width: 342 / 390, x: 24 / 390, y: y / 720 });

const CODE_OUTPUT = "Sent inv_204 to ana@example.com";

const CODE_KEY = `\`\`\`bash title=".env"
MARLOWICK_KEY=sk_test_…
\`\`\``;

const CODE_FILE = `\`\`\`ts title="src/send.ts" {6-8}
import { Marlowick } from "marlowick";

const client = new Marlowick({ maxRetries: 0 });

const invoice = await client.invoices.send({
  to: "ana@example.com",
  lines: [{ name: "Oak table", price: 480 }],
  dueInDays: 14,
});

console.log(\`Sent \${invoice.id} to \${invoice.to}\`);
\`\`\``;

const CODE_RUN = `\`\`\`bash
npx tsx --env-file=.env src/send.ts
\`\`\`

\`\`\`text
${CODE_OUTPUT}
\`\`\``;

export const COMPANY_COURSES: PageCourse[] = [
  alone({
    icon: "banknote",
    key: "paid-without-chasing",
    kind: "why",
    screens: [
      {
        alt: ALL_PAID,
        content: {
          frame: { height: 0.76, width: 1, x: 0, y: 0 },
          text: t(
            "Every invoice paid, and nobody had to **ask twice**.",
            "Todas as faturas pagas, e ninguém precisou **pedir duas vezes**.",
          ),
        },
        picture: paidInvoices,
      },
      {
        content: {
          text: t(
            "Most late customers aren’t broke. They forgot.",
            "Quem atrasa quase sempre tem o dinheiro. Só esqueceu.",
          ),
          visual: {
            axisStart: null,
            categories: [
              t("Forgot", "Esqueceu"),
              t("Short on money", "Estava sem dinheiro"),
              t("Didn’t agree with the bill", "Não concordou com a conta"),
            ],
            categoryLabel: t("Reason", "Motivo"),
            chart: "bar",
            kind: "chart",
            series: [{ name: t("Late invoices", "Faturas atrasadas"), values: [62, 24, 14] }],
            source: t(
              "Marlowick, 1,200 late invoices in 2026",
              "Marlowick, 1.200 faturas atrasadas em 2026",
            ),
            title: t("Why invoices are paid late", "Por que as faturas atrasam"),
            unit: "%",
            valueLabel: t("Late invoices", "Faturas atrasadas"),
          },
        },
      },
      {
        content: {
          compare: {
            others: [
              {
                goodFor: t("Free, and you already have it", "De graça, e você já tem"),
                name: t("A note in your calendar", "Um aviso na agenda"),
                stopsAt: t("You still write to everyone", "Você ainda escreve para cada um"),
              },
              {
                goodFor: t("You hear what’s going on", "Você entende o que houve"),
                name: t("A phone call", "Uma ligação"),
                stopsAt: t("It’s awkward every time", "É chato toda vez"),
              },
            ],
            ours: {
              goodFor: t("Writes to them before it’s late", "Avisa antes de atrasar"),
              name: t("Marlowick", "Marlowick"),
              stopsAt: t("Can’t settle a disagreement", "Não resolve uma discordância"),
            },
          },
          text: t("Three ways to ask for your money", "Três jeitos de pedir seu dinheiro"),
        },
      },
      {
        alt: NOTE,
        content: {
          frame: { height: 0.56, width: 1, x: 0, y: 0 },
          text: t(
            "It sends a kind note **3 days before**, so there’s nothing to chase.",
            "Ele manda um recado gentil **3 dias antes**. Não sobra o que cobrar.",
          ),
        },
        picture: reminder(true),
      },
      {
        alt: ALL_PAID,
        content: {
          action: {
            label: t("Turn on my reminders", "Ligar meus lembretes"),
            url: "https://marlowick.example/reminders",
          },
          frame: { height: 0.76, width: 1, x: 0, y: 0 },
          text: t("Your turn. It takes a minute.", "Sua vez. Leva um minuto."),
        },
        picture: paidInvoices,
      },
    ],
    title: t("Get paid without chasing anyone", "Receba sem cobrar ninguém"),
  }),
  alone({
    icon: "calendar",
    key: "when-to-remind",
    kind: "why",
    screens: [
      {
        content: {
          options: [
            { id: "due", isCorrect: false, text: t("On the day it’s due", "No dia do vencimento") },
            { id: "before", isCorrect: true, text: t("3 days before", "3 dias antes") },
            { id: "after", isCorrect: false, text: t("A week after", "Uma semana depois") },
          ],
          question: t(
            "When does one reminder get the most invoices paid?",
            "Quando um só lembrete faz mais gente pagar?",
          ),
          reveal: t(
            "Before the day, it’s a favor. After it, it’s a complaint.",
            "Antes do dia, é um favor. Depois, vira cobrança.",
          ),
          variant: "guess",
        },
        kind: "hook",
      },
      {
        alt: NOTE,
        content: {
          action: {
            label: t("Turn on my reminders", "Ligar meus lembretes"),
            url: "https://marlowick.example/reminders",
          },
          frame: { height: 0.56, width: 1, x: 0, y: 0 },
          text: t("One switch, and it does that for you.", "Um botão, e ele faz isso por você."),
        },
        picture: reminder(true),
      },
    ],
    title: t("The best day for a reminder", "O melhor dia para lembrar"),
  }),
  alone({
    icon: "smartphone",
    key: "send-an-invoice",
    kind: "howTo",
    screens: [
      {
        alt: SENT,
        content: {
          frame: { height: 0.5, width: 1, x: 0, y: 0 },
          text: t(
            "In a minute you’ll have this: your invoice, **sent and opened**.",
            "Em um minuto você tem isto: sua fatura **enviada e aberta**.",
          ),
          title: t("An invoice, sent and opened", "Uma fatura enviada e aberta"),
        },
        picture: invoiceSent,
      },
      {
        alt: t(
          "A finished job with a Make invoice button",
          "Um trabalho pronto com o botão Criar fatura",
        ),
        content: {
          frame: { height: 0.62, width: 1, x: 0, y: 0 },
          ring: buttonAt(360),
          text: t(
            "Open a job you finished. Press **Make invoice**.",
            "Abra um trabalho pronto. Toque em **Criar fatura**.",
          ),
          title: t("Start from a finished job", "Comece por um trabalho pronto"),
        },
        picture: finishedJob,
      },
      {
        alt: t("The new invoice with a Send button", "A nova fatura com o botão Enviar"),
        content: {
          frame: { height: 0.58, width: 1, x: 0, y: 0 },
          ring: buttonAt(330),
          text: t(
            "The lines are already there. Check the day and press **Send**.",
            "Os itens já estão lá. Confira o dia e toque em **Enviar**.",
          ),
          title: t("Check the day and send it", "Confira o dia e envie"),
        },
        picture: invoiceDraft,
      },
      {
        alt: SENT,
        content: {
          action: {
            label: t("Make my first invoice", "Criar minha primeira fatura"),
            url: "https://marlowick.example/invoices/new",
          },
          frame: { height: 0.5, width: 1, x: 0, y: 0 },
          text: t(
            "It says when they **opened** it. Now one of yours.",
            "Aqui você vê quando ela foi **aberta**. Agora a sua.",
          ),
          title: t("See when they open it", "Veja quando abrirem"),
        },
        picture: invoiceSent,
      },
    ],
    title: t("Send an invoice from your phone", "Envie uma fatura pelo celular"),
  }),
  alone({
    icon: "laptop",
    key: "send-from-code",
    kind: "howTo",
    screens: [
      {
        content: {
          text: t(
            `In five minutes your own code sends this.\n\n\`\`\`text\n${CODE_OUTPUT}\n\`\`\``,
            `Em cinco minutos, seu próprio código envia isto.\n\n\`\`\`text\n${CODE_OUTPUT}\n\`\`\``,
          ),
          title: t("What your code sends", "O que seu código envia"),
        },
      },
      {
        content: {
          action: {
            label: t("Open API keys", "Abrir as chaves"),
            url: "https://marlowick.example/keys",
          },
          text: t(
            `Copy a **test key** and put it in \`.env\`. It never bills anyone.\n\n${CODE_KEY}`,
            `Copie uma **chave de teste** e coloque em \`.env\`. Ela nunca cobra ninguém.\n\n${CODE_KEY}`,
          ),
          title: t("Add a test key to .env", "Ponha a chave de teste em .env"),
        },
      },
      {
        content: {
          text: t(
            `Say who pays and for what.\n\n${CODE_FILE}\n\nRetries are off, so nobody gets the same invoice twice.`,
            `Diga quem paga e pelo quê.\n\n${CODE_FILE}\n\nSem novas tentativas, ninguém recebe a mesma fatura duas vezes.`,
          ),
          title: t("Create src/send.ts", "Crie src/send.ts"),
        },
      },
      {
        content: {
          text: t(
            "An email that bounces isn’t an error, so check the `status`.\n\n| status | What happened |\n| --- | --- |\n| `sent` | It’s on its way |\n| `held` | It can’t go out, and `reason` says why |",
            "Um e-mail que volta não é um erro. Por isso, confira o `status`.\n\n| status | O que aconteceu |\n| --- | --- |\n| `sent` | Está a caminho |\n| `held` | Não pode sair, e `reason` diz por quê |",
          ),
          title: t("Check the status", "Confira o status"),
        },
      },
      {
        content: {
          action: {
            label: t("Read the docs", "Ler a documentação"),
            url: "https://marlowick.example/docs",
          },
          text: t(
            `Run it. You get the number of the invoice.\n\n${CODE_RUN}\n\n| You see | Do this |\n| --- | --- |\n| \`401\` | Copy the key again, without a space at the end |`,
            `Rode. Você recebe o número da fatura.\n\n${CODE_RUN}\n\n| Se aparecer | Faça isto |\n| --- | --- |\n| \`401\` | Copie a chave de novo, sem espaço no fim |`,
          ),
          title: t("Run it", "Rode"),
        },
      },
    ],
    title: t("Send an invoice from your code", "Envie uma fatura pelo seu código"),
  }),
  {
    chapters: [
      {
        lessons: [
          { from: "send-an-invoice" },
          {
            screens: [
              {
                alt: t("14 days picked on an invoice", "14 dias escolhidos em uma fatura"),
                content: {
                  frame: { height: 0.62, width: 1, x: 0, y: 0 },
                  text: t(
                    "**14 days** works well. People pay by a date they can see.",
                    "**14 dias** é um bom prazo. As pessoas pagam até a data que veem.",
                  ),
                },
                picture: dueChoices,
              },
              {
                content: {
                  text: t(
                    "In Settings, open **Invoices** and choose **14 days**. Every new invoice starts with it.",
                    "Nos Ajustes, abra **Faturas** e escolha **14 dias**. Toda fatura nova já começa assim.",
                  ),
                },
              },
              {
                alt: t(
                  "The new invoice, due on May 15",
                  "A nova fatura, com vencimento em 15 de maio",
                ),
                content: {
                  frame: { height: 0.38, width: 1, x: 0, y: 0 },
                  text: t(
                    "The invoice says the day, **May 15**, so nobody has to count.",
                    "A fatura mostra o dia, **15 de maio**. Ninguém precisa contar.",
                  ),
                },
                picture: invoiceDraft,
              },
            ],
            title: t("Say when it’s due", "Diga quando vence"),
          },
          {
            screens: [
              {
                alt: t(
                  "An invoice asking for €144 now and €336 later",
                  "Uma fatura que pede €144 agora e €336 depois",
                ),
                content: {
                  frame: { height: 0.66, width: 1, x: 0, y: 0 },
                  text: t(
                    "You’ll have the first **€144** before you buy the wood.",
                    "Você recebe os primeiros **€144** antes de comprar a madeira.",
                  ),
                },
                picture: depositInvoice(true),
              },
              {
                alt: t("A new invoice with Deposit off", "Uma nova fatura com Sinal desligado"),
                content: {
                  frame: { height: 0.55, width: 1, x: 0, y: 0 },
                  ring: { height: 44 / 720, width: 68 / 390, x: 304 / 390, y: 212 / 720 },
                  text: t("On the invoice, turn on **Deposit**.", "Na fatura, ligue **Sinal**."),
                },
                picture: depositInvoice(false),
              },
              {
                alt: t("The deposit and the rest", "O sinal e o restante"),
                content: {
                  frame: { height: 0.3, width: 1, x: 0, y: 0.38 },
                  text: t(
                    "It asks for **30% today** and the rest when you’re done.",
                    "Ela pede **30% hoje** e o resto quando você terminar.",
                  ),
                },
                picture: depositInvoice(true),
              },
            ],
            title: t("Ask for a deposit", "Peça um sinal"),
          },
        ],
        title: t("Send it right", "Envie do jeito certo"),
      },
      {
        lessons: [
          {
            screens: [
              {
                alt: t("The reminder switch, off", "O botão do lembrete, desligado"),
                content: {
                  frame: { height: 0.36, width: 1, x: 0, y: 0 },
                  ring: { height: 44 / 720, width: 68 / 390, x: 304 / 390, y: 130 / 720 },
                  text: t(
                    "In Reminders, turn on **3 days before**.",
                    "Em Lembretes, ligue **3 dias antes**.",
                  ),
                },
                picture: reminder(false),
              },
              {
                alt: NOTE,
                content: {
                  action: {
                    label: t("Open my reminders", "Abrir meus lembretes"),
                    url: "https://marlowick.example/reminders",
                  },
                  frame: { height: 0.56, width: 1, x: 0, y: 0 },
                  text: t(
                    "It’s on, for every invoice you send.",
                    "Pronto, vale para toda fatura que você enviar.",
                  ),
                },
                picture: reminder(true),
              },
            ],
            title: t("Turn on reminders", "Ligue os lembretes"),
          },
          {
            screens: [
              {
                alt: NOTE,
                content: {
                  frame: { height: 0.26, width: 1, x: 0, y: 0.29 },
                  text: t(
                    "This is the **note** your customer gets.",
                    "Este é o **recado** que seu cliente recebe.",
                  ),
                },
                picture: reminder(true),
              },
              {
                alt: NOTE,
                content: {
                  action: {
                    label: t("Change the words", "Mudar o texto"),
                    url: "https://marlowick.example/reminders/note",
                  },
                  frame: { height: 0.56, width: 1, x: 0, y: 0 },
                  text: t("You can write it the way you talk.", "Dá para escrever do seu jeito."),
                },
                picture: reminder(true),
              },
            ],
            title: t("Read what your customer gets", "Veja o que seu cliente recebe"),
          },
          {
            screens: [
              {
                alt: t(
                  "Open invoices, the late one first",
                  "Faturas em aberto, a atrasada primeiro",
                ),
                content: {
                  frame: { height: 0.52, width: 1, x: 0, y: 0 },
                  ring: { height: 82 / 720, width: 366 / 390, x: 12 / 390, y: 108 / 720 },
                  text: t(
                    "**Waiting** puts whoever is late first. Open it.",
                    "**Em aberto** mostra primeiro quem atrasou. Abra.",
                  ),
                },
                picture: openInvoices,
              },
              {
                content: {
                  options: [
                    {
                      id: "again",
                      isCorrect: false,
                      text: t("Send a third email", "Mandar o terceiro e-mail"),
                    },
                    { id: "call", isCorrect: true, text: t("Call them", "Ligar") },
                    {
                      id: "wait",
                      isCorrect: false,
                      text: t("Wait another week", "Esperar mais uma semana"),
                    },
                  ],
                  question: t(
                    "Two reminders went out and nothing came. What now?",
                    "Dois lembretes saíram e nada. E agora?",
                  ),
                  reveal: t(
                    "Two notes with no answer mean something’s wrong. A call finds out what.",
                    "Dois recados sem resposta são sinal de problema. Uma ligação descobre qual.",
                  ),
                  variant: "guess",
                },
                kind: "hook",
              },
              {
                alt: t(
                  "A late invoice with a Call button",
                  "Uma fatura atrasada com o botão Ligar",
                ),
                content: {
                  action: {
                    label: t("Open my invoices", "Abrir minhas faturas"),
                    url: "https://marlowick.example/invoices",
                  },
                  frame: { height: 0.62, width: 1, x: 0, y: 0 },
                  text: t(
                    "Their number is right under what already went out.",
                    "O telefone está logo embaixo do que já foi enviado.",
                  ),
                },
                picture: lateInvoice,
              },
            ],
            title: t("Know when to call", "Saiba quando ligar"),
          },
        ],
        title: t("Let it follow up", "Deixe que ele cobre"),
      },
    ],
    icon: "stacked coins",
    key: "get-paid-for-every-job",
    kind: "howTo",
    line: t(
      "Send each job's invoice from your phone, and let Marlowick remind whoever is late",
      "Mande a fatura de cada trabalho pelo celular e deixe o Marlowick lembrar quem atrasar",
    ),
    needs: t("You need a free Marlowick account", "Você precisa de uma conta grátis na Marlowick"),
    title: t("Get paid for every job", "Receba por cada trabalho"),
  },
];

/** Names a row of the seeded company, so writing it again finds it. */
type CompanyId = (row: string) => string;

async function writeScreen({
  companyId,
  db,
  id,
  language,
  lessonId,
  organizationId,
  position,
  screen: { alt, content, kind = "explanation", picture },
}: {
  companyId: CompanyId;
  db: TransactionClient;
  id: string;
  language: SeedLanguage;
  lessonId: string;
  organizationId: string;
  position: number;
  screen: Screen;
}) {
  const drawn = picture?.(language);
  const mediaAssetId = drawn ? companyId(`picture:${id}`) : null;

  if (drawn && mediaAssetId) {
    const asset = { ...drawn, kind: "image" as const, organizationId, ...OWN_PICTURE };

    await db
      .insert(tables.mediaAssets)
      .values({ ...asset, id: mediaAssetId, reuseKey: mediaAssetId })
      .onConflictDoUpdate({ set: asset, target: tables.mediaAssets.id });
  }

  const image = alt && { image: { alt: alt.in(language), prompt: alt.in(language) } };

  const step = {
    content: { ...localizeObject(content, language), ...image },
    kind,
    lessonId,
    mediaAssetId,
    position,
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.steps)
    .values({ ...step, id })
    .onConflictDoUpdate({ set: step, target: tables.steps.id });
}

type Writer = { companyId: CompanyId; db: TransactionClient; organizationId: string };

const toLessonRow = ({
  key,
  language,
  place,
}: {
  key: string;
  language: SeedLanguage;
  place: string;
}) => `page-lesson:${key}:${place}:${language}`;

const toWritten = ({
  language,
  organizationId,
  title,
}: {
  language: SeedLanguage;
  organizationId: string;
  title: string;
}) => ({
  language,
  normalizedTitle: normalizeString(title),
  organizationId,
  slug: normalizeString(title).replaceAll(/[^a-z0-9]+/gu, "-"),
  title,
  visibility: "public" as const,
  ...SEED_PROVENANCE,
});

async function writeLesson(
  { companyId, db, organizationId }: Writer,
  {
    chapterId,
    language,
    lesson: { screens, title },
    lessonId,
    originalId,
  }: {
    chapterId: string;
    language: SeedLanguage;
    lesson: PageLesson;
    lessonId: string;
    originalId: string | null;
  },
) {
  const lesson = {
    ...toWritten({ language, organizationId, title: title.in(language) }),
    contentStatus: "completed" as const,
    description: "",
    estimatedMinutes: 1,
    homeChapterId: chapterId,
    identityKey: lessonId,
    level: "beginner" as const,
    originalId,
  };

  await db
    .insert(tables.lessons)
    .values({ ...lesson, id: lessonId })
    .onConflictDoUpdate({ set: lesson, target: tables.lessons.id });

  await Promise.all(
    screens.map((screen, position) =>
      writeScreen({
        companyId,
        db,
        id: companyId(`page-screen:${lessonId}:${position}`),
        language,
        lessonId,
        organizationId,
        position,
        screen,
      }),
    ),
  );
}

async function writeChapter(
  writer: Writer,
  {
    chapter: { lessons, title },
    courseId,
    key,
    language,
    position,
  }: {
    chapter: PageChapter;
    courseId: string;
    key: string;
    language: SeedLanguage;
    position: number;
  },
) {
  const { companyId, db, organizationId } = writer;
  const toId = (spoken: SeedLanguage) => companyId(`page-chapter:${key}:${position}:${spoken}`);
  const isMain = language === MAIN;
  const id = toId(language);
  const written = toWritten({ language, organizationId, title: title.in(language) });

  const chapter = {
    ...written,
    description: written.title,
    homeCourseId: courseId,
    identityKey: id,
    level: "beginner" as const,
    originalId: isMain ? null : toId(MAIN),
    outlineStatus: "completed" as const,
  };

  await db
    .insert(tables.chapters)
    .values({ ...chapter, id })
    .onConflictDoUpdate({ set: chapter, target: tables.chapters.id });

  await db
    .insert(tables.courseChapters)
    .values({ chapterId: id, courseId, level: "beginner", position })
    .onConflictDoNothing();

  await Promise.all(
    lessons.map(async (lesson, index) => {
      const row =
        "from" in lesson
          ? { key: lesson.from, place: "0:0" }
          : { key, place: `${position}:${index}` };

      const lessonId = companyId(toLessonRow({ ...row, language }));
      const originalId = isMain ? null : companyId(toLessonRow({ ...row, language: MAIN }));

      if ("screens" in lesson) {
        await writeLesson(writer, { chapterId: id, language, lesson, lessonId, originalId });
      }

      await db
        .insert(tables.chapterLessons)
        .values({ chapterId: id, lessonId, position: index })
        .onConflictDoNothing();
    }),
  );
}

export async function writeCompanyLessons({
  companyId,
  db,
  organizationId,
  productId,
}: {
  companyId: CompanyId;
  db: TransactionClient;
  organizationId: string;
  productId: string;
}): Promise<string[]> {
  const writer = { companyId, db, organizationId };

  async function writeCourse({
    course: { chapters, icon, key, kind, line, needs, title: name },
    language,
    position,
  }: {
    course: PageCourse;
    language: SeedLanguage;
    position: number;
  }): Promise<string> {
    const id = companyId(`page-course:${key}:${language}`);
    const written = toWritten({ language, organizationId, title: name.in(language) });

    const course = {
      ...written,
      archivedAt: null,
      description: line?.in(language) ?? written.title,
      outlineStatus: "completed" as const,
    };

    await db
      .insert(tables.courses)
      .values({ ...course, id })
      .onConflictDoUpdate({ set: course, target: tables.courses.id });

    await Promise.all(
      chapters.map((chapter, place) =>
        writeChapter(writer, { chapter, courseId: id, key, language, position: place }),
      ),
    );

    const place =
      language === MAIN
        ? { icon, kind, productId }
        : { originalId: companyId(`page-course:${key}:${MAIN}`) };

    const listed = {
      ...place,
      hiddenAt: null,
      language,
      needs: needs?.in(language) ?? null,
      position,
    };

    await db
      .insert(tables.academyCourses)
      .values({ ...listed, courseId: id })
      .onConflictDoUpdate({ set: listed, target: tables.academyCourses.courseId });

    return id;
  }

  // A translation stands on its original, which has to be there first.
  const writeInEach = async (course: PageCourse) => {
    const position = COMPANY_COURSES.indexOf(course);
    const id = await writeCourse({ course, language: MAIN, position });

    await Promise.all(
      SEED_LANGUAGES.filter((language) => language !== MAIN).map((language) =>
        writeCourse({ course, language, position }),
      ),
    );

    return id;
  };

  // A course holds lessons that stand by themselves too, so those come before it.
  const [courses = [], alones = []] = [true, false].map((hasLine) =>
    COMPANY_COURSES.filter(({ line }) => (line !== undefined) === hasLine),
  );

  const first = await Promise.all(alones.map((course) => writeInEach(course)));
  const then = await Promise.all(courses.map((course) => writeInEach(course)));
  return [...then, ...first];
}
