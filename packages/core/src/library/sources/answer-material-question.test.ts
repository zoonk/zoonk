import { randomUUID } from "node:crypto";
import { answerFromMaterial } from "@zoonk/ai/tasks/material/answer-from-material";
import { db, eq, matching, tables } from "@zoonk/db";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { answerMaterialQuestion } from "./answer-material-question";
import { PAGE_BREAK } from "./source-contract";
import { PPTX_CONTENT_TYPE } from "./source-limits";

function mockAnswer(data: { answer: string; found: boolean; refs: string[] }) {
  vi.mocked(answerFromMaterial).mockResolvedValueOnce({
    data,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "openai",
      requestedModel: "openai/gpt-6-luna",
      runId: randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function learnerWithSlides() {
  const user = await userFixture();

  const slides = await sourceFixture({
    extractedText: ["Glicólise", "Saldo: 2 ATP por glicose"].join(PAGE_BREAK),
    kind: "upload",
    mimeType: PPTX_CONTENT_TYPE,
    ownerId: user.id,
    title: "Aula 5",
    visibility: "private",
  });

  await learnerSourceFixture({ sourceId: slides.id, userId: user.id });
  mockSession(user.id);

  return { slides, user };
}

describe(answerMaterialQuestion, () => {
  beforeEach(() => {
    mockSession(null);
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("waits to claim an assist while any asked-about source is being read", async () => {
    const { slides, user } = await learnerWithSlides();

    const photo = await sourceFixture({
      ownerId: user.id,
      readState: "owed",
      visibility: "private",
    });

    await learnerSourceFixture({ sourceId: photo.id, userId: user.id });

    await expect(
      answerMaterialQuestion({
        language: "pt",
        question: "Qual o saldo da glicólise?",
        sourceIds: [slides.id, photo.id],
      }),
    ).resolves.toStrictEqual({ status: "materialReading" });

    expect(answerFromMaterial).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("answers from the learner's own material with the slides it came from", async () => {
    const { slides, user } = await learnerWithSlides();
    mockAnswer({ answer: "Sobram 2 ATP por glicose.", found: true, refs: ["S1:2", "S1:7"] });

    const result = await answerMaterialQuestion({
      language: "pt",
      question: "Qual o saldo da glicólise?",
      sourceIds: [slides.id],
    });

    expect(result).toStrictEqual({
      answer: {
        answer: "Sobram 2 ATP por glicose.",
        citations: [{ page: 2, title: "Aula 5", unit: "slide" }],
        found: true,
      },
      status: "answered",
    });

    expect(vi.mocked(answerFromMaterial).mock.calls.at(-1)?.[0].material).toContain(
      '<page ref="S1:2" of="Aula 5, slide 2">',
    );

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "tutorMessage", userId: user.id }),
      ),
    ).resolves.toBe(1);
  });

  it("keeps the last question available across distinct outages and charges the answer once", async () => {
    const { slides, user } = await learnerWithSlides();
    await usageRecordsFixture({ count: 9, kind: "tutorMessage", userId: user.id });

    const ask = (question: string) =>
      answerMaterialQuestion({ language: "pt", question, sourceIds: [slides.id] });

    vi.mocked(answerFromMaterial)
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("unavailable"));

    await expect(ask("Quanto ATP?")).rejects.toThrow("offline");
    await expect(ask("Qual o saldo?")).rejects.toThrow("unavailable");

    mockAnswer({ answer: "Sobram 2 ATP.", found: true, refs: ["S1:2"] });

    await expect(ask("Qual o saldo?")).resolves.toMatchObject({ status: "answered" });
    await expect(ask("O que sobra?")).resolves.toMatchObject({ status: "limitReached" });
    expect(answerFromMaterial).toHaveBeenCalledTimes(3);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({
          costMicros: { gt: 0 },
          kind: "tutorMessage",
          releasedAt: { isNotNull: true },
          userId: user.id,
        }),
      ),
    ).resolves.toBe(2);
  });

  it("never answers from another learner's material", async () => {
    const { slides } = await learnerWithSlides();
    await signInLearner();

    await expect(
      answerMaterialQuestion({ language: "pt", question: "O que é ATP?", sourceIds: [slides.id] }),
    ).resolves.toStrictEqual({ status: "notFound" });

    expect(answerFromMaterial).not.toHaveBeenCalledWith(
      expect.objectContaining({ question: "O que é ATP?" }),
    );
  });

  it("requires a session", async () => {
    await expect(
      answerMaterialQuestion({ language: "pt", question: "Oi?", sourceIds: [randomUUID()] }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
