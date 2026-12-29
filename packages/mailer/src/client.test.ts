import { afterEach, describe, expect, it, vi } from "vitest";

const otpBody = "<h2>123456</h2>";

async function getSendEmail() {
  vi.resetModules();

  const { sendEmail } = await import("./client");

  return sendEmail;
}

describe("sendEmail", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("fails in deployed environments when the mailer api key is missing", async () => {
    vi.stubEnv("MAILER_API_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");

    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const sendEmail = await getSendEmail();

    const { data, error } = await sendEmail({
      htmlBody: otpBody,
      subject: "Your OTP code",
      to: "user@example.com",
    });

    expect(data).toBeNull();

    expect(error).toStrictEqual(
      new Error("MAILER_API_KEY is required to send email outside development."),
    );

    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(otpBody);
    expect(JSON.stringify(info.mock.calls)).not.toContain(otpBody);
  });

  it("skips addresses that can never receive mail, and still sends the rest", async () => {
    vi.stubEnv("MAILER_API_KEY", "hello-key");
    vi.stubEnv("STORE_REVIEW_EMAIL", "Store@zoonk.com");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ok: true }));
    const sendEmail = await getSendEmail();

    const skipped = await Promise.all(
      [
        "walk-9f5b0fca@zoonk.test",
        "Agent@Zoonk.TEST",
        "a@b.example",
        "a@b.invalid",
        "a@localhost",
        "dana@example.com",
        "robot@cloudtestlabaccounts.com",
        "store@zoonk.com",
      ].map((to) => sendEmail({ htmlBody: otpBody, subject: "Your OTP code", to })),
    );

    expect(skipped.every(({ error }) => error === null)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    await Promise.all(
      ["learner@zoonk.testing.com", "learner@myexample.com"].map((to) =>
        sendEmail({ htmlBody: otpBody, subject: "Your OTP code", to }),
      ),
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("emails only our own addresses from a preview", async () => {
    vi.stubEnv("MAILER_API_KEY", "hello-key");
    vi.stubEnv("VERCEL_ENV", "preview");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ok: true }));
    const sendEmail = await getSendEmail();
    const email = { htmlBody: otpBody, subject: "Your OTP code" };

    await expect(sendEmail({ ...email, to: "nina@company.com" })).resolves.toMatchObject({
      error: null,
    });

    expect(fetchMock).not.toHaveBeenCalled();

    await sendEmail({ ...email, to: "staff+walk@zoonk.com" });

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("sends reminders from their own agent with custom headers, and reports a refusal's status", async () => {
    vi.stubEnv("MAILER_REMINDERS_API_KEY", "reminders-key");

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("busy", { headers: { "Retry-After": "30" }, status: 429 }));

    vi.spyOn(console, "error").mockImplementation(() => {});
    const sendEmail = await getSendEmail();
    const { MailerError } = await import("./client");

    const { error } = await sendEmail({
      headers: { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      sender: "reminders",
      subject: "Study reminder",
      textBody: "Italian is next",
      to: "learner@myexample.com",
    });

    expect(error).toStrictEqual(new MailerError({ retryAfter: "30", status: 429 }));

    const [, init] = fetchMock.mock.calls[0] ?? [];

    expect(init?.headers).toMatchObject({ Authorization: "reminders-key" });

    expect(JSON.parse(typeof init?.body === "string" ? init.body : "")).toMatchObject({
      from: { address: "reminders@zoonk.com" },
      mime_headers: { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
  });
});
