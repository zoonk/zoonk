import { type TeamsEmail, getTeamsUrl } from "@zoonk/core/teams/messages/send-messages";
import { MailerError, sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { type MessageWords } from "./message-parts";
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
/** How bright each channel looks, and from where dark letters read better. */
const BRIGHTNESS = { blue: 0.114, green: 0.587, red: 0.299 } as const;
const BRIGHT = 150;
const HEX = 16;

function read(channel: string): number {
  return Number.parseInt(channel, HEX);
}

/** White or dark letters, whichever reads on the company's own color. */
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

function render({
  company,
  url,
  words,
}: {
  company: TeamsEmail["company"];
  url: string;
  words: MessageWords;
}) {
  const { action, lines, note, subject, title = subject } = words;

  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 12px">${escapeHtml(line).replaceAll("\n", "<br />")}</p>`)
    .join("");

  return `<div style="${FONT};font-size:15px;line-height:1.6;color:${INK};max-width:480px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px"><tr><td>${renderMark(company)}</td><td style="padding-left:12px;font-weight:600">${escapeHtml(company.name)}</td></tr></table><h1 style="font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-0.02em;margin:0 0 16px">${escapeHtml(title)}</h1>${paragraphs}<p style="margin:24px 0 0"><a href="${escapeHtml(url)}" style="${BUTTON}">${escapeHtml(action.label)}</a></p>${note ? `<p style="margin:28px 0 0;font-size:12px;color:${MUTED}">${escapeHtml(note)}</p>` : ""}</div>`;
}

function writeMessage(message: TeamsEmail): Promise<MessageWords> {
  switch (message.kind) {
    case "answer":
      return MESSAGE_WRITERS.answer(message);

    case "approved":
      return MESSAGE_WRITERS.approved(message);

    case "asked":
      return MESSAGE_WRITERS.asked(message);

    case "askedToPay":
      return MESSAGE_WRITERS.askedToPay(message);

    case "bill":
      return MESSAGE_WRITERS.bill(message);

    case "buddy":
      return MESSAGE_WRITERS.buddy(message);

    case "dueSoon":
      return MESSAGE_WRITERS.dueSoon(message);

    case "firstMonth":
      return MESSAGE_WRITERS.firstMonth(message);

    case "given":
      return MESSAGE_WRITERS.given(message);

    case "invite":
      return MESSAGE_WRITERS.invite(message);

    case "leadWeek":
      return MESSAGE_WRITERS.leadWeek(message);

    case "newPeople":
      return MESSAGE_WRITERS.newPeople(message);

    case "wrong":
      return MESSAGE_WRITERS.wrong(message);

    case "shown":
      return MESSAGE_WRITERS.shown(message);
    case "shownAnswer":
      return MESSAGE_WRITERS.shownAnswer(message);
    case "wrongAnswer":
      return MESSAGE_WRITERS.wrongAnswer(message);

    case "notice":
      return MESSAGE_WRITERS.notice(message);

    case "nudge":
      return MESSAGE_WRITERS.nudge(message);

    case "question":
      return MESSAGE_WRITERS.question(message);

    default:
      return message satisfies never;
  }
}

/**
 * In the company's name and look. `refused`: nobody got it. An unknown answer may already be in an inbox, so it
 * counts as sent.
 */
export async function sendTeamsEmail(message: TeamsEmail): Promise<"refused" | "sent"> {
  const written = await writeMessage(message);
  const words = message.words ? { ...written, lines: [message.words] } : written;
  const url = getTeamsUrl(words.action.path);

  const { error } = await sendEmail({
    htmlBody: render({ company: message.company, url, words }),
    subject: words.subject,
    textBody: [
      words.title ?? words.subject,
      ...words.lines,
      `${words.action.label}: ${url}`,
      ...(words.note ? [words.note] : []),
    ].join("\n\n"),
    to: message.to,
  });

  return error instanceof MailerError ? "refused" : "sent";
}
