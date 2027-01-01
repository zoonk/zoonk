import { type TeamsMessageKind } from "@zoonk/core/teams/messages/message-facts";
import { type TeamsEmail } from "@zoonk/core/teams/messages/send-messages";
import { getTeamsUrl } from "@zoonk/core/teams/teams-url";
import { MailerError, sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { getExtracted } from "next-intl/server";
import { type MessageWords, type Written, present } from "./message-parts";
import { MESSAGE_WRITERS } from "./message-words";

const FONT = "font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#18181b";
const MUTED = "#71717a";

const BUTTON = `display:inline-block;padding:10px 22px;line-height:24px;border-radius:10px;background:${INK};color:#fafafa;text-decoration:none;font-weight:600`;

function getInitials(name: string): string {
  return name
    .split(/\s+/u)
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const HEX_CHANNELS = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;
const BRIGHTNESS = { blue: 0.114, green: 0.587, red: 0.299 } as const;
const BRIGHT = 150;
const HEX = 16;

function read(channel: string): number {
  return Number.parseInt(channel, HEX);
}

function inkOn(color: string): string {
  const { blue = "0", green = "0", red = "0" } = HEX_CHANNELS.exec(color)?.groups ?? {};

  const brightness =
    read(red) * BRIGHTNESS.red + read(green) * BRIGHTNESS.green + read(blue) * BRIGHTNESS.blue;

  return brightness > BRIGHT ? INK : "#ffffff";
}

function renderMark({ color, logo, name }: TeamsEmail["company"]): string {
  if (logo) {
    return `<img src="${escapeHtml(logo)}" width="32" height="32" alt="" style="display:block;border-radius:7px;object-fit:contain" />`;
  }

  const fill = color ?? INK;

  return `<div style="width:32px;height:32px;line-height:32px;border-radius:7px;background:${escapeHtml(fill)};color:${inkOn(fill)};text-align:center;font-size:13px;font-weight:600">${escapeHtml(getInitials(name))}</div>`;
}

function getHeading({ items, subject, title }: MessageWords): string | null {
  return title ?? (items ? null : subject);
}

function renderItems(items: NonNullable<MessageWords["items"]>): string {
  const list = items
    .map(({ day, title }) => {
      const under = day ? `<span style="color:${MUTED}">${escapeHtml(day)}</span>` : "";
      return `<p style="margin:0 0 16px"><strong style="display:block;font-size:17px;line-height:1.35;font-weight:600;text-wrap:balance">${escapeHtml(title)}</strong>${under}</p>`;
    })
    .join("");

  // What's beside a month isn't in it, so the list stands apart from the words over it.
  return `<div style="margin-top:24px">${list}</div>`;
}

function render({
  company,
  url,
  words,
}: {
  company: TeamsEmail["company"];
  url: string;
  words: MessageWords;
}) {
  const { action, items, lines, note } = words;
  const title = getHeading(words);

  const paragraphs = lines
    .map(
      (line) =>
        `<p style="margin:0 0 12px;text-wrap:pretty">${escapeHtml(line).replaceAll("\n", "<br />")}</p>`,
    )
    .join("");

  const heading =
    title &&
    `<h1 style="font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-0.02em;margin:0 0 16px;text-wrap:balance">${escapeHtml(title)}</h1>`;

  return `<div style="${FONT};font-size:15px;line-height:1.6;color:${INK};max-width:480px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px"><tr><td>${renderMark(company)}</td><td style="padding-left:12px;font-weight:600">${escapeHtml(company.name)}</td></tr></table>${heading ?? ""}${paragraphs}${items ? renderItems(items) : ""}<p style="margin:24px 0 0"><a href="${escapeHtml(url)}" style="${BUTTON}">${escapeHtml(action.label)}</a></p>${note ? `<p style="margin:28px 0 0;font-size:12px;color:${MUTED}">${escapeHtml(note)}</p>` : ""}</div>`;
}

function writeMessage<Kind extends TeamsMessageKind>(
  kind: Kind,
  message: Written<Kind>,
): Promise<MessageWords> {
  return MESSAGE_WRITERS[kind](message);
}

/**
 * Whoever isn't in yet has one key at a time, so each email's button is it, and the page it names comes after the
 * press.
 */
async function openWith({
  locale,
  personName,
  wayIn,
  words,
}: Pick<TeamsEmail, "locale" | "personName" | "wayIn"> & { words: MessageWords }): Promise<{
  note?: string;
  url: string;
}> {
  const page = words.action.path;

  if (!wayIn) {
    return { note: words.note, url: getTeamsUrl(page) };
  }

  const t = await getExtracted({ locale });

  return {
    note:
      words.note ??
      t({
        description: "Small print of an email that signs somebody in. {name} is who it's for.",
        message: "For {name}. The link works once, in the next 14 days.",
        values: { name: personName },
      }),
    url: getTeamsUrl(page ? `${wayIn}?next=${encodeURIComponent(page)}` : wayIn),
  };
}

/** `refused`: nobody got it. `unsure`: no answer came back, so it may be in an inbox already. */
export async function sendTeamsEmail(message: TeamsEmail): Promise<"refused" | "sent" | "unsure"> {
  const written = await writeMessage(message.kind, message);
  const said = message.words ? { ...written, lines: [message.words] } : written;
  const { note, url } = await openWith({ ...message, words: said });
  const words = { ...said, note };

  const { error } = await sendEmail({
    htmlBody: render({ company: message.company, url, words }),
    reference: message.id,
    subject: words.subject,
    textBody: [
      ...present([getHeading(words)]),
      ...words.lines,
      ...(words.items ?? []).map(({ day, title }) => (day ? `${title}\n${day}` : title)),
      `${words.action.label}: ${url}`,
      ...(words.note ? [words.note] : []),
    ].join("\n\n"),
    to: message.to,
  });

  if (!error) {
    return "sent";
  }

  return error instanceof MailerError ? "refused" : "unsure";
}
