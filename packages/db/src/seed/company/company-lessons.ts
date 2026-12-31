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
import { finishedJob, invoiceDraft, invoiceSent, paidInvoices, reminder } from "./invoice-screens";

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

type PageCourse = {
  /** A thin icon's name, since its first screen is a screenshot. */
  icon: string;
  key: string;
  kind: "howTo" | "why";
  lessons: PageLesson[];
  /** What someone has by the end of a course. A lesson by itself has none. */
  line?: Localized;
  title: Localized;
};

const SENT = t("An invoice for €480, sent and opened", "Uma fatura de €480, enviada e aberta");

const NOTE = t(
  "The reminder is on, with the note a customer gets under it",
  "O lembrete está ligado, com o recado que o cliente recebe embaixo",
);

const ALL_PAID = t("Five invoices, all paid", "Cinco faturas, todas pagas");

const buttonAt = (y: number) => ({ height: 56 / 720, width: 342 / 390, x: 24 / 390, y: y / 720 });

export const COMPANY_COURSES: PageCourse[] = [
  {
    icon: "banknote",
    key: "paid-without-chasing",
    kind: "why",
    lessons: [
      {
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
      },
    ],
    title: t("Get paid without chasing anyone", "Receba sem cobrar ninguém"),
  },
  {
    icon: "calendar",
    key: "when-to-remind",
    kind: "why",
    lessons: [
      {
        screens: [
          {
            content: {
              options: [
                {
                  id: "due",
                  isCorrect: false,
                  text: t("On the day it’s due", "No dia do vencimento"),
                },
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
              text: t(
                "One switch, and it does that for you.",
                "Um botão, e ele faz isso por você.",
              ),
            },
            picture: reminder(true),
          },
        ],
        title: t("The best day for a reminder", "O melhor dia para lembrar"),
      },
    ],
    title: t("The best day for a reminder", "O melhor dia para lembrar"),
  },
  {
    icon: "smartphone",
    key: "send-an-invoice",
    kind: "howTo",
    lessons: [
      {
        screens: [
          {
            alt: SENT,
            content: {
              frame: { height: 0.5, width: 1, x: 0, y: 0 },
              text: t(
                "In a minute you’ll have this: your invoice, **sent and opened**.",
                "Em um minuto você tem isto: sua fatura **enviada e aberta**.",
              ),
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
            },
            picture: invoiceSent,
          },
        ],
        title: t("Send an invoice from your phone", "Envie uma fatura pelo celular"),
      },
    ],
    title: t("Send an invoice from your phone", "Envie uma fatura pelo celular"),
  },
  {
    icon: "bell",
    key: "set-up-reminders",
    kind: "howTo",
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
        title: t("Turn them on", "Ligue os lembretes"),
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
    ],
    line: t(
      "Late invoices get asked for without you.",
      "As faturas atrasadas são cobradas sem você.",
    ),
    title: t("Set up reminders", "Configure os lembretes"),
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
  async function writeCourse({
    course: { icon, key, kind, lessons, line, title: name },
    language,
    position,
  }: {
    course: PageCourse;
    language: SeedLanguage;
    position: number;
  }): Promise<string> {
    const id = companyId(`page-course:${key}:${language}`);
    const chapterId = companyId(`page-chapter:${key}:${language}`);
    const title = name.in(language);
    const slug = normalizeString(title).replaceAll(" ", "-");

    const written = {
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      slug,
      title,
      visibility: "public" as const,
      ...SEED_PROVENANCE,
    };

    const outline = { ...written, description: title, outlineStatus: "completed" as const };
    const course = { ...outline, archivedAt: null, description: line?.in(language) ?? title };
    const isMain = language === MAIN;

    const chapter = {
      ...outline,
      identityKey: chapterId,
      level: "beginner" as const,
      originalId: isMain ? null : companyId(`page-chapter:${key}:${MAIN}`),
    };

    await db
      .insert(tables.courses)
      .values({ ...course, id })
      .onConflictDoUpdate({ set: course, target: tables.courses.id });

    await db
      .insert(tables.chapters)
      .values({ ...chapter, id: chapterId })
      .onConflictDoUpdate({ set: chapter, target: tables.chapters.id });

    await db
      .insert(tables.courseChapters)
      .values({ chapterId, courseId: id, level: "beginner", position: 0 })
      .onConflictDoNothing();

    await Promise.all(
      lessons.map(async ({ screens, title: lessonName }, index) => {
        const lessonId = companyId(`page-lesson:${key}:${index}:${language}`);
        const lessonTitle = lessonName.in(language);

        const lesson = {
          ...written,
          contentStatus: "completed" as const,
          description: "",
          estimatedMinutes: 1,
          homeChapterId: chapterId,
          identityKey: lessonId,
          level: "beginner" as const,
          normalizedTitle: normalizeString(lessonTitle),
          originalId: isMain ? null : companyId(`page-lesson:${key}:${index}:${MAIN}`),
          slug: `${slug}-${index + 1}`,
          title: lessonTitle,
        };

        await db
          .insert(tables.lessons)
          .values({ ...lesson, id: lessonId })
          .onConflictDoUpdate({ set: lesson, target: tables.lessons.id });

        await db
          .insert(tables.chapterLessons)
          .values({ chapterId, lessonId, position: index })
          .onConflictDoNothing();

        await Promise.all(
          screens.map((screen, place) =>
            writeScreen({
              companyId,
              db,
              id: companyId(`page-screen:${key}:${index}:${place}:${language}`),
              language,
              lessonId,
              organizationId,
              position: place,
              screen,
            }),
          ),
        );
      }),
    );

    const place = isMain
      ? { icon, kind, productId }
      : { originalId: companyId(`page-course:${key}:${MAIN}`) };

    const listed = { ...place, hiddenAt: null, language, position };

    await db
      .insert(tables.academyCourses)
      .values({ ...listed, courseId: id })
      .onConflictDoUpdate({ set: listed, target: tables.academyCourses.courseId });

    return id;
  }

  return Promise.all(
    COMPANY_COURSES.map(async (course, position) => {
      // A translation stands on its original, which has to be there first.
      const id = await writeCourse({ course, language: MAIN, position });

      await Promise.all(
        SEED_LANGUAGES.filter((language) => language !== MAIN).map((language) =>
          writeCourse({ course, language, position }),
        ),
      );

      return id;
    }),
  );
}
