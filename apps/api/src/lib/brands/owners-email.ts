import "server-only";
import { MailerError, sendEmail } from "@zoonk/mailer";
import { escapeHtml } from "@zoonk/utils/escape-html";

/** `open` is the button's label. */
export type OwnersEmail = { body: string; open: string; title: string };

function render({ body, open, title }: OwnersEmail, url: string): string {
  const button =
    "display:inline-block;padding:10px 18px;line-height:24px;border-radius:10px;background:#18181b;color:#fafafa;text-decoration:none;font-weight:600";

  return `<div style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#18181b;max-width:560px"><h1 style="font-size:20px;font-weight:600;margin:0 0 8px">${escapeHtml(title)}</h1><p style="margin:0 0 20px">${escapeHtml(body)}</p><p style="margin:0"><a href="${escapeHtml(url)}" style="${button}">${escapeHtml(open)}</a></p></div>`;
}

/**
 * One email to each of a company's owners. `refused`: none of them got it. An unknown answer may
 * already be in an inbox, so it counts as sent.
 */
export async function sendToOwners({
  owners,
  url,
  words,
}: {
  owners: readonly string[];
  url: string;
  words: OwnersEmail;
}): Promise<"refused" | "sent"> {
  const results = await Promise.all(
    owners.map((to) =>
      sendEmail({
        htmlBody: render(words, url),
        subject: words.title,
        textBody: [words.title, words.body, `${words.open}: ${url}`].join("\n\n"),
        to,
      }),
    ),
  );

  return results.length > 0 && results.every(({ error }) => error instanceof MailerError)
    ? "refused"
    : "sent";
}
