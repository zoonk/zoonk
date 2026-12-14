import { FocusTestFlow } from "@zoonk/learn/focus-test/focus-test-flow";
import { type PlacementOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { noteNavigationStart } from "@zoonk/utils/page-visit";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLearnScreen } from "../_test-utils/learn-screen";

function question(id: string): PlacementOutcome {
  return {
    attempt: null,
    focusTest: {
      checkpoint: null,
      offer: null,
      sitting: { answered: 2, hint: null, id, minutes: 15, questions: 15, subject: null },
      subjects: [],
      suggestsFocus: true,
    },
    next: {
      context: null,
      format: "multipleChoice",
      image: null,
      itemId: "item",
      options: ["A", "B"],
      question: "Which one?",
      skillId: "skill",
      visual: null,
    },
    result: null,
    status: "ready",
    trueFalseLabels: "trueFalse",
  };
}

function focusTest() {
  const id = crypto.randomUUID();
  const initial = question(id);
  const answer = vi.fn().mockResolvedValue({ status: "unavailable" });
  const finish = vi.fn().mockResolvedValue({ focusTest: null });
  const get = vi.fn();
  const onDone = vi.fn().mockResolvedValue(true);

  const open = () =>
    renderLearnScreen(
      <OnboardingPage backHref="/plan">
        <FocusTestFlow
          actions={{ answer, finish, get, start: vi.fn() }}
          goalId="goal"
          host="plan"
          initial={initial}
          onDone={onDone}
          readWarmUp={vi.fn()}
          run={null}
          subject="History"
        />
      </OnboardingPage>,
    );

  return { answer, finish, get, id, onDone, open };
}

describe("Focus submissions", () => {
  it.each(["finish", "read"])("keeps Stop when navigation interrupts the %s", async (during) => {
    const { finish, get, id, onDone, open } = focusTest();
    const request = Promise.withResolvers<null>();

    finish.mockImplementationOnce(async () => {
      if (during === "read") {
        return null;
      }

      await request.promise;
      return { focusTest: null };
    });

    get.mockImplementationOnce(async () => {
      await request.promise;
      return { status: "unavailable" };
    });

    const first = open();
    await page.getByRole("link", { name: "Leave" }).click();
    await page.getByRole("button", { name: "Stop and use my answers" }).click();

    await expect.poll(() => (during === "finish" ? finish : get).mock.calls.length).toBe(1);

    noteNavigationStart();
    const retry = page.getByRole("button", { name: "Try again" });

    await expect.element(retry).toBeVisible();

    first.unmount();
    const second = open();
    request.resolve(null);

    await expect.element(retry).toBeVisible();
    expect(onDone).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledOnce();
    expect(get).toHaveBeenCalledTimes(during === "finish" ? 0 : 1);

    await retry.click();

    await expect.poll(() => onDone.mock.calls.length).toBe(1);

    const input = { answered: 2, attemptId: id };

    expect(finish.mock.calls).toStrictEqual([[input], [input]]);

    second.unmount();
    open();

    await expect.element(retry).not.toBeInTheDocument();
  });

  it.each(["answer", "read"])(
    "retries the same answer after leaving during the %s",
    async (during) => {
      const { answer, finish, get, id, open } = focusTest();
      const request = Promise.withResolvers<PlacementOutcome>();

      answer.mockImplementationOnce(async () =>
        during === "read" ? { status: "failed" } : request.promise,
      );

      get.mockImplementationOnce(() => request.promise);
      const first = open();
      await page.getByRole("button", { name: "I don't know yet" }).click();

      await expect.poll(() => (during === "answer" ? answer : get).mock.calls.length).toBe(1);

      noteNavigationStart();
      const retry = page.getByRole("button", { name: "Try again" });

      await expect.element(retry).toBeVisible();

      first.unmount();
      open();
      request.resolve({ status: "failed" });

      await expect.element(retry).toBeVisible();

      expect(answer).toHaveBeenCalledExactlyOnceWith({
        answer: { dontKnow: true },
        attemptId: id,
        durationMs: expect.any(Number),
        itemId: "item",
      });

      expect(get).toHaveBeenCalledTimes(during === "answer" ? 0 : 1);

      await retry.click();

      await expect.poll(() => answer.mock.calls.length).toBe(2);
      expect(answer.mock.calls[1]).toStrictEqual(answer.mock.calls[0]);
      expect(finish).not.toHaveBeenCalled();
    },
  );
});
