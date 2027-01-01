import { type SeedLanguage, t } from "../_utils/localize";

const WIDTH = 390;
const HEIGHT = 720;
const GREEN = "#1f6f5c";
const INK = "#16211d";
const MUTED = "#6b7a74";
const LINE = "#e3e9e6";
const LATE = "#b4532a";

/** A phone's screen of the company's invented app, drawn so the seed needs no picture files. */
function screen(parts: readonly string[]): { height: number; url: string; width: number } {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="Helvetica, Arial, sans-serif">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
    ...parts,
    "</svg>",
  ].join("");

  return { height: HEIGHT, url: `data:image/svg+xml,${encodeURIComponent(svg)}`, width: WIDTH };
}

type Words = {
  anchor?: "end" | "middle" | "start";
  bold?: boolean;
  fill?: string;
  size?: number;
  x: number;
  y: number;
};

function words(
  text: string,
  { anchor = "start", bold = false, fill = INK, size = 16, x, y }: Words,
): string {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${bold ? 700 : 400}" text-anchor="${anchor}">${text}</text>`;
}

function button(text: string, y: number): string {
  return [
    `<rect x="24" y="${y}" width="342" height="56" rx="14" fill="${GREEN}"/>`,
    words(text, { anchor: "middle", bold: true, fill: "#ffffff", size: 18, x: 195, y: y + 35 }),
  ].join("");
}

const title = (text: string) => words(text, { bold: true, size: 28, x: 24, y: 78 });

function row({
  detail,
  end,
  endFill = INK,
  name,
  y,
}: {
  detail: string;
  end: string;
  endFill?: string;
  name: string;
  y: number;
}): string {
  return [
    words(name, { bold: true, size: 18, x: 24, y: y + 32 }),
    words(detail, { fill: MUTED, size: 15, x: 24, y: y + 56 }),
    words(end, { anchor: "end", bold: true, fill: endFill, size: 18, x: 366, y: y + 32 }),
    `<path d="M24 ${y + 78}H366" stroke="${LINE}"/>`,
  ].join("");
}

function toggle(y: number, isOn: boolean): string {
  return [
    `<rect x="310" y="${y}" width="56" height="32" rx="16" fill="${isOn ? GREEN : "#cfd8d4"}"/>`,
    `<circle cx="${isOn ? 350 : 326}" cy="${y + 16}" r="13" fill="#ffffff"/>`,
  ].join("");
}

const DAY_BEFORE = t("3 days before", "3 dias antes");
const PAID = t("Paid", "Paga");

type Screen = (language: SeedLanguage) => ReturnType<typeof screen>;

export const paidInvoices: Screen = (language) =>
  screen([
    title(t("Invoices", "Faturas").in(language)),
    ...[
      { amount: 480, name: "Mara Lindt" },
      { amount: 1250, name: "Oak & Pine" },
      { amount: 310, name: "Teo Ramos" },
      { amount: 640, name: "Studio Nine" },
      { amount: 220, name: "Ada Brook" },
    ].map(({ amount, name }, index) =>
      row({
        detail: `€${amount}`,
        end: PAID.in(language),
        endFill: GREEN,
        name: name.replace("&", "&amp;"),
        y: 110 + index * 88,
      }),
    ),
  ]);

export const finishedJob: Screen = (language) =>
  screen([
    title(t("Fence for Mara", "Cerca da Mara").in(language)),
    words(t("Finished today", "Pronto hoje").in(language), { fill: MUTED, x: 24, y: 108 }),
    row({
      detail: t("6 hours", "6 horas").in(language),
      end: "€300",
      name: t("Work", "Trabalho").in(language),
      y: 140,
    }),
    row({
      detail: t("12 boards", "12 tábuas").in(language),
      end: "€180",
      name: t("Wood", "Madeira").in(language),
      y: 228,
    }),
    button(t("Make invoice", "Criar fatura").in(language), 360),
  ]);

export const invoiceDraft: Screen = (language) =>
  screen([
    title(t("New invoice", "Nova fatura").in(language)),
    row({ detail: "mara@lindt.example", end: "€480", name: "Mara Lindt", y: 110 }),
    row({
      detail: t("In 14 days", "Em 14 dias").in(language),
      end: t("May 15", "15 de maio").in(language),
      name: t("Due", "Vence").in(language),
      y: 198,
    }),
    button(t("Send", "Enviar").in(language), 330),
  ]);

export const invoiceSent: Screen = (language) =>
  screen([
    title("Mara Lindt"),
    words("€480", { bold: true, fill: GREEN, size: 44, x: 24, y: 142 }),
    row({
      detail: t("Today, 4:10 PM", "Hoje, 16:10").in(language),
      end: "✓",
      endFill: GREEN,
      name: t("Sent", "Enviada").in(language),
      y: 170,
    }),
    row({
      detail: t("Today, 4:26 PM", "Hoje, 16:26").in(language),
      end: "✓",
      endFill: GREEN,
      name: t("Opened", "Aberta").in(language),
      y: 258,
    }),
  ]);

export const reminder =
  (isOn: boolean): Screen =>
  (language) =>
    screen([
      title(t("Reminders", "Lembretes").in(language)),
      words(DAY_BEFORE.in(language), { bold: true, size: 18, x: 24, y: 148 }),
      words(t("By email", "Por e-mail").in(language), { fill: MUTED, size: 15, x: 24, y: 172 }),
      toggle(136, isOn),
      `<path d="M24 196H366" stroke="${LINE}"/>`,
      ...(isOn
        ? [
            `<rect x="24" y="224" width="342" height="150" rx="16" fill="#eef5f2"/>`,
            words(t("Hi Mara,", "Oi, Mara,").in(language), { size: 17, x: 44, y: 262 }),
            words(t("a quick note that this", "só um lembrete de que").in(language), {
              size: 17,
              x: 44,
              y: 292,
            }),
            words(t("is due on Friday.", "isto vence na sexta.").in(language), {
              size: 17,
              x: 44,
              y: 318,
            }),
          ]
        : []),
    ]);

const DUE = t("Due", "Vence");
const DUE_DAY = t("May 15", "15 de maio");

/** When an invoice is due, with 14 days picked. */
export const dueChoices: Screen = (language) =>
  screen([
    title(DUE.in(language)),
    ...[
      t("As soon as they get it", "Assim que receber"),
      t("In 7 days", "Em 7 dias"),
      t("In 14 days", "Em 14 dias"),
      t("In 30 days", "Em 30 dias"),
    ].map((choice, index) =>
      row({
        detail: index === 2 ? DUE_DAY.in(language) : "",
        end: index === 2 ? "✓" : "",
        endFill: GREEN,
        name: choice.in(language),
        y: 110 + index * 88,
      }),
    ),
  ]);

/** A new invoice that asks for part of the money before the work. */
export const depositInvoice =
  (isOn: boolean): Screen =>
  (language) =>
    screen([
      title(t("New invoice", "Nova fatura").in(language)),
      row({ detail: "mara@lindt.example", end: "€480", name: "Mara Lindt", y: 110 }),
      words(t("Deposit", "Sinal").in(language), { bold: true, size: 18, x: 24, y: 230 }),
      words(t("Part of it before you start", "Uma parte antes de começar").in(language), {
        fill: MUTED,
        size: 15,
        x: 24,
        y: 254,
      }),
      toggle(218, isOn),
      `<path d="M24 276H366" stroke="${LINE}"/>`,
      ...(isOn
        ? [
            row({
              detail: t("30%, today", "30%, hoje").in(language),
              end: "€144",
              endFill: GREEN,
              name: t("Now", "Agora").in(language),
              y: 286,
            }),
            row({
              detail: DUE_DAY.in(language),
              end: "€336",
              name: t("When it’s done", "Quando terminar").in(language),
              y: 374,
            }),
          ]
        : []),
      button(t("Send", "Enviar").in(language), isOn ? 490 : 330),
    ]);

/** The invoices nobody paid yet, the late one first. */
export const openInvoices: Screen = (language) =>
  screen([
    title(t("Waiting", "Em aberto").in(language)),
    row({
      detail: t("4 days late", "4 dias de atraso").in(language),
      end: "€1250",
      endFill: LATE,
      name: "Oak &amp; Pine",
      y: 110,
    }),
    row({
      detail: t("Due Friday", "Vence na sexta").in(language),
      end: "€480",
      name: "Mara Lindt",
      y: 198,
    }),
    row({
      detail: t("Due May 22", "Vence em 22 de maio").in(language),
      end: "€220",
      name: "Ada Brook",
      y: 286,
    }),
  ]);

/** One late invoice, with what already went out and a button to call. */
export const lateInvoice: Screen = (language) =>
  screen([
    title("Oak &amp; Pine"),
    words("€1250", { bold: true, fill: LATE, size: 44, x: 24, y: 142 }),
    row({
      detail: t("3 days before", "3 dias antes").in(language),
      end: "✓",
      endFill: GREEN,
      name: t("Reminder", "Lembrete").in(language),
      y: 170,
    }),
    row({
      detail: t("On the day", "No dia").in(language),
      end: "✓",
      endFill: GREEN,
      name: t("Reminder", "Lembrete").in(language),
      y: 258,
    }),
    button(t("Call them", "Ligar").in(language), 370),
  ]);
