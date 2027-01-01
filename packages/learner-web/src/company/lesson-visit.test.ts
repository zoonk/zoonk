import { describe, expect, it, vi } from "vitest";
import { getWorkflowAuthHeaders } from "../lib/workflow/auth-headers";
import { createLessonVisit } from "./lesson-visit";

vi.mock("../lib/workflow/auth-headers");

const visit = () => createLessonVisit({ brandSlug: "acme", lessonId: crypto.randomUUID() });

function listenForSends() {
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));

  return () =>
    send.mock.calls.map(([, init]) => ({
      body: typeof init?.body === "string" && JSON.parse(init.body),
      who: new Headers(init?.headers).get("authorization"),
    }));
}

describe(createLessonVisit, () => {
  it("says who opened it from the first thing it sends, so a company's own team never counts", async () => {
    const sends = listenForSends();
    const session = Promise.withResolvers<{ Authorization: string }>();
    vi.mocked(getWorkflowAuthHeaders).mockReturnValue(session.promise);

    const { finish, knowPerson, open } = visit();
    knowPerson();
    open();
    finish();
    session.resolve({ Authorization: "Bearer mine" });

    await vi.waitFor(() =>
      expect(sends()).toStrictEqual([
        { body: { opened: true }, who: "Bearer mine" },
        { body: { finished: true }, who: "Bearer mine" },
      ]),
    );
  });

  it("still counts, naming nobody, when who it is can't be read", async () => {
    const sends = listenForSends();
    vi.mocked(getWorkflowAuthHeaders).mockRejectedValue(new Error("Offline"));

    const { knowPerson, open } = visit();
    knowPerson();
    open();

    await vi.waitFor(() => expect(sends()).toStrictEqual([{ body: { opened: true }, who: null }]));
  });
});
