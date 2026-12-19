import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import {
  examBlueprintFixture,
  goalSourceFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { getReferenceSyllabusNeed, loadGoalCurriculumInputs } from "./goal-curriculum-inputs";
import {
  getGraphQuestions,
  isAwaitingGraphAnswers,
  toScopedGraphPrompt,
} from "./shared-graph-prompt";

describe(loadGoalCurriculumInputs, () => {
  it("knows a guest and a plan already built, with the courses a rebuild keeps, and skips explain questions", async () => {
    const guest = await userFixture();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });

    const [goal, question, course, otherLanguage] = await Promise.all([
      goalFixture({ userId: guest.id }),
      goalFixture({ kind: "explain", userId: guest.id }),
      courseFixture({ country: "PT", language: "en", title: "Multivariable calculus" }),
      courseFixture({ language: "pt", title: "Cálculo vetorial" }),
    ]);

    const skill = { area: null, lessons: 1, round: 0, weight: null };

    await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          { ...skill, courseIds: [course.id], name: "Find partial derivatives", skillId: "a" },
          { ...skill, courseIds: [course.id], name: "Evaluate double integrals", skillId: "b" },
          { ...skill, courseIds: [otherLanguage.id], name: "Calcular rotacionais", skillId: "c" },
        ],
      },
    });

    await expect(loadGoalCurriculumInputs(goal.id)).resolves.toMatchObject({
      hasPlanGraph: true,
      isGuest: true,
      planCourses: [
        {
          audience: null,
          country: "PT",
          id: course.id,
          ownerId: null,
          skills: ["Find partial derivatives", "Evaluate double integrals"],
          title: "Multivariable calculus",
        },
      ],
      usesTools: true,
    });

    await expect(loadGoalCurriculumInputs(question.id)).resolves.toBeNull();
  });

  it("tells the graph a goal's product and titles its course for the release the goal pins", async () => {
    const [brand, user] = await Promise.all([brandFixture({ name: "Acme" }), userFixture()]);
    const docs = await sourceFixture({ extractedText: "Gizmo docs", title: "Gizmo docs" });

    const product = await productFixture({
      docsSourceId: docs.id,
      name: "Gizmo",
      organizationId: brand.id,
    });

    const release = await productReleaseFixture({ name: "Gizmo 2", productId: product.id });

    const [main, pinned, undecided] = await Promise.all([
      goalFixture({ productCheckedAt: new Date(), productId: product.id, userId: user.id }),
      goalFixture({
        productCheckedAt: new Date(),
        productId: product.id,
        productReleaseId: release.id,
        userId: user.id,
      }),
      goalFixture({ userId: user.id }),
    ]);

    await expect(loadGoalCurriculumInputs(main.id)).resolves.toMatchObject({
      graphPrompt: { product: { brand: "Acme", courseTitle: "Gizmo", name: "Gizmo" } },
      product: { courseTitle: "Gizmo", id: product.id, pinnedReleaseId: null },
      productChecked: true,
      references: [{ text: docs.extractedText, title: "Gizmo docs" }],
    });

    const linked = await Promise.all(
      [1, 2, 3].map((index) =>
        sourceFixture({ extractedText: `Linked ${index}`, title: `Linked ${index}` }),
      ),
    );

    await Promise.all(
      linked.map((source) =>
        learnerSourceFixture({ goalId: main.id, sourceId: source.id, userId: user.id }),
      ),
    );

    await expect(loadGoalCurriculumInputs(main.id)).resolves.toMatchObject({
      references: [{ title: "Gizmo docs" }],
    });

    await expect(loadGoalCurriculumInputs(pinned.id)).resolves.toMatchObject({
      product: { courseTitle: "Gizmo 2", pinnedReleaseId: release.id },
    });

    await expect(loadGoalCurriculumInputs(undecided.id)).resolves.toMatchObject({
      graphPrompt: { product: null },
      product: null,
      productChecked: false,
      references: [],
    });
  });

  it("waits for the onboarding answers that shape the graph, only for goals typed in onboarding", async () => {
    const user = await userFixture();
    const onboardingId = crypto.randomUUID();

    const [asking, answered, skippedRole, notOnboarding] = await Promise.all([
      goalFixture({
        details: { answered: [], onboardingId, subject: "Statistics" },
        userId: user.id,
      }),
      goalFixture({
        details: {
          answered: ["purpose", "level"],
          level: "none",
          onboardingId,
          purpose: "overview",
        },
        userId: user.id,
      }),
      goalFixture({
        details: { answered: ["role"], level: "basic", onboardingId, purpose: "work" },
        userId: user.id,
      }),
      goalFixture({ details: { subject: "Statistics" }, userId: user.id }),
    ]);

    const inputs = await Promise.all(
      [asking, answered, skippedRole, notOnboarding].map((goal) =>
        loadGoalCurriculumInputs(goal.id),
      ),
    );

    expect(
      inputs.map(
        (item) => item && isAwaitingGraphAnswers({ inputs: item, scope: { ownerId: user.id } }),
      ),
    ).toStrictEqual([true, false, false, false]);

    expect(inputs[1]?.graphPrompt).toMatchObject({ context: undefined, ownLevel: "none" });
  });

  it("asks a career change for the role they're aiming for", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: {
        answered: [],
        level: "none",
        onboardingId: crypto.randomUUID(),
        purpose: "careerChange",
        role: "Teacher",
      },
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    expect(inputs).toMatchObject({
      graphPrompt: { context: '{"role":"Teacher"}', purpose: "careerChange" },
      sharedContext: undefined,
      unansweredQuestions: expect.arrayContaining(["role"]),
    });
  });

  it("gives a shared curriculum the goal's general form and fixed choices, never the learner's words", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: {
        field: "design",
        followUps: [{ answer: "Na escola Santa Rita, em Pelotas", question: "Onde?" }],
        level: "none",
        purpose: "careerChange",
        reason: "Cansei de dar aula para a Maria",
        role: "Professora",
        targetPosition: "UX designer",
      },
      prompt: "Sou a Joana, professora em Pelotas, e quero virar UX designer",
      title: "Tornar-se UX designer",
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs) {
      throw new Error("Expected the goal's inputs");
    }

    const shared = toScopedGraphPrompt({
      inputs,
      scope: { generalGoal: "Trabalhar como UX designer", ownerId: null },
    });

    const owned = toScopedGraphPrompt({ inputs, scope: { generalGoal: null, ownerId: user.id } });

    expect(shared).toMatchObject({
      context: '{"field":"design"}',
      goal: "Trabalhar como UX designer",
      purpose: "careerChange",
    });

    expect(JSON.stringify(shared)).not.toMatch(
      /Joana|Pelotas|Professora|Maria|Santa Rita|Tornar-se/u,
    );

    expect(owned.goal).toBe(goal.prompt);
    expect(owned.context).toMatch(/Professora/u);

    expect(shared.ownLevel).toBe("none");
  });

  it("keeps an upload still being read out of the goal's references, which a shared plan reads", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", userId: user.id });

    const upload = await sourceFixture({
      extractedText: "Lista do Prof. Lima, turma 3B",
      readState: "owed",
      visibility: "private",
    });

    await goalSourceFixture({ goalId: goal.id, sourceId: upload.id });

    await expect(loadGoalCurriculumInputs(goal.id)).resolves.toMatchObject({
      hasMaterial: false,
      references: [],
    });
  });

  it("writes a class test's shared graph from its general subject, never the class's name for the test or the learner's answers", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: {
        classTest: true,
        examName: "Prova do Prof. Lima, turma 3B",
        followUps: [{ answer: "Colégio Santa Rita, em Pelotas", question: "Qual escola?" }],
      },
      kind: "exam",
      language: "pt",
      prompt: "Passar na prova de Cálculo 1 do Prof. Lima",
      title: "Prova do Prof. Lima",
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs) {
      throw new Error("Expected the goal's inputs");
    }

    const shared = toScopedGraphPrompt({
      inputs,
      scope: { generalGoal: "Cálculo 1", ownerId: null },
    });

    expect(inputs.examIdentity).toBeNull();
    expect(shared.goal).toBe("Cálculo 1");
    expect(JSON.stringify(shared)).not.toMatch(/Lima|3B|Santa Rita|Pelotas/u);
  });

  it("writes a broad learn goal's shared graph one band at a time, and a private course's whole", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { courseLevel: "intermediate", level: "basic", purpose: "deep" },
      prompt: "Physics",
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs) {
      throw new Error("Expected the goal's inputs");
    }

    const shared = toScopedGraphPrompt({
      inputs,
      scope: { generalGoal: "Physics", ownerId: null },
    });

    const owned = toScopedGraphPrompt({ inputs, scope: { generalGoal: null, ownerId: user.id } });

    expect(shared.courseLevel).toBe("intermediate");
    expect(owned.courseLevel).toBeUndefined();
    expect(owned.context ?? "").not.toContain("courseLevel");
  });

  it("tells the graph a goal is bounded, and keeps a field's researched syllabus out of its coverage check", async () => {
    const user = await userFixture();

    const source = await sourceFixture({
      extractedText: "Whole field syllabus",
      title: "Syllabus",
    });

    const goal = await goalFixture({
      details: { breadth: "bounded", courseLevel: "intermediate", level: "none", purpose: "deep" },
      prompt: "Anemia em pacientes com insuficiência cardíaca",
      userId: user.id,
    });

    await learnerSourceFixture({
      goalId: goal.id,
      origin: "research",
      sourceId: source.id,
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs) {
      throw new Error("Expected the goal's inputs");
    }

    const shared = toScopedGraphPrompt({
      inputs,
      scope: { generalGoal: "Anemia na insuficiência cardíaca", ownerId: null },
    });

    expect(inputs.references).toStrictEqual([]);
    expect(inputs.graphPrompt.context).toBeUndefined();
    expect(shared).toMatchObject({ breadth: "bounded", purpose: "deep" });
    expect(shared.courseLevel).toBeUndefined();
  });

  it("writes an exam's shared graph from the exam alone, never its first learner's words, target or level", async () => {
    const [user, blueprint] = await Promise.all([
      userFixture(),
      examBlueprintFixture({ name: "ENEM", role: null }),
    ]);

    const details = {
      examName: "ENEM",
      examTarget: "admission",
      examYear: 2027,
      institution: "UFMG",
      knownSubjects: ["Ciências Humanas"],
      level: "advanced",
      reason: "Meu pai é médico em Pelotas",
      targetCourse: "Medicina",
      targetScore: "750",
    };

    const [linked, understood] = await Promise.all([
      goalFixture({
        details,
        examBlueprintId: blueprint.id,
        kind: "exam",
        prompt: "Sou o Lucas: quero tirar 750 no ENEM pra passar em Medicina na UFMG",
        title: "Passar no ENEM com 750 em Medicina",
        userId: user.id,
      }),
      goalFixture({
        details,
        kind: "exam",
        prompt: "Sou o Lucas: quero tirar 750 no ENEM pra passar em Medicina na UFMG",
        title: "Passar no ENEM com 750 em Medicina",
        userId: user.id,
      }),
    ]);

    const [linkedInputs, understoodInputs] = await Promise.all([
      loadGoalCurriculumInputs(linked.id),
      loadGoalCurriculumInputs(understood.id),
    ]);

    if (!linkedInputs || !understoodInputs) {
      throw new Error("Expected the goals' inputs");
    }

    const scope = {
      generalGoal: "Preparação para o ENEM com foco em 750 pontos para Medicina",
      ownerId: null,
    };

    const prompts = [linkedInputs, understoodInputs].map((inputs) =>
      toScopedGraphPrompt({ inputs, scope }),
    );

    for (const prompt of prompts) {
      expect(prompt).toMatchObject({ context: undefined, goal: "ENEM", ownLevel: undefined });
      expect(JSON.stringify(prompt)).not.toMatch(/Lucas|Pelotas|pai|750|Medicina|UFMG|Humanas/u);
    }

    expect(linkedInputs.examIdentity).toBe("ENEM");

    const owned = toScopedGraphPrompt({
      inputs: linkedInputs,
      scope: { generalGoal: null, ownerId: user.id },
    });

    expect(owned).toMatchObject({ goal: linked.prompt, ownLevel: "advanced" });
    expect(owned.context).toMatch(/Medicina/u);
  });

  it("writes a language's shared graph the same before and after the level test, which places each learner", async () => {
    const user = await userFixture();

    const answers = {
      kind: "language" as const,
      language: "pt",
      prompt: "Quero ficar fluente em italiano",
      targetLanguage: "it",
      title: "Falar italiano com fluência",
      userId: user.id,
    };

    const [beforeTest, afterTest] = await Promise.all([
      goalFixture({ ...answers, details: { answered: ["reason", "level"], level: "basic" } }),
      goalFixture({
        ...answers,
        details: { answered: ["reason", "level"], level: "B1+", levelTest: { answers: [] } },
      }),
    ]);

    const [before, after] = await Promise.all([
      loadGoalCurriculumInputs(beforeTest.id),
      loadGoalCurriculumInputs(afterTest.id),
    ]);

    if (!before || !after) {
      throw new Error("Expected the goals' inputs");
    }

    const scope = { generalGoal: answers.title, ownerId: null };

    expect(toScopedGraphPrompt({ inputs: after, scope })).toStrictEqual(
      toScopedGraphPrompt({ inputs: before, scope }),
    );

    expect(toScopedGraphPrompt({ inputs: after, scope }).ownLevel).toBeUndefined();

    expect(
      toScopedGraphPrompt({ inputs: after, scope: { generalGoal: null, ownerId: user.id } }),
    ).toMatchObject({ ownLevel: "intermediate" });
  });
});

describe(isAwaitingGraphAnswers, () => {
  it.each([
    { kind: "learn", privateGraph: false, readsAnswers: false },
    { kind: "learn", privateGraph: true, readsAnswers: true },
    { kind: "exam", privateGraph: false, readsAnswers: false },
    { kind: "language", privateGraph: false, readsAnswers: false },
  ] as const)(
    "$kind, private=$privateGraph: a late answer its prompt reads rebuilds it, and none is waited for",
    async ({ kind, privateGraph, readsAnswers }) => {
      const user = await userFixture();

      const personal = {
        followUps: [{ answer: "Budgeting at work", question: "Which tasks?" }],
        role: "Accountant",
        tasks: "Monthly reports",
        ...(kind !== "learn" && {
          level: "advanced",
          purpose: "deep",
          reason: "Travel",
          targetScore: "B2",
        }),
      };

      const details = {
        answered: [],
        onboardingId: crypto.randomUUID(),
        ...(kind === "learn" && { level: "basic", purpose: "work" }),
        ...(kind === "exam" && { examName: "ENEM", examTarget: "score" }),
        followUps: [{ answer: null, question: "Which tasks?" }],
      };

      const goal = await goalFixture({
        details,
        kind,
        targetLanguage: kind === "language" ? "it" : null,
        userId: user.id,
      });

      const before = await loadGoalCurriculumInputs(goal.id);

      await prisma.goal.update({
        data: { details: { ...details, ...personal, answered: ["role", "followUps"] } },
        where: { id: goal.id },
      });

      const after = await loadGoalCurriculumInputs(goal.id);

      if (!before || !after) {
        throw new Error("Expected curriculum inputs");
      }

      const scope = {
        generalGoal: privateGraph ? null : "Accounting",
        ownerId: privateGraph ? user.id : null,
      };

      const beforePrompt = toScopedGraphPrompt({ inputs: before, scope });
      const afterPrompt = toScopedGraphPrompt({ inputs: after, scope });

      expect(getGraphQuestions({ inputs: before, scope }).includes("role")).toBe(readsAnswers);
      expect(isAwaitingGraphAnswers({ inputs: before, scope })).toBe(false);

      expect(JSON.stringify(afterPrompt) === JSON.stringify(beforePrompt)).toBe(!readsAnswers);
    },
  );

  it.each(["purpose"] as const)(
    "a shared learn graph still reads and waits for %s",
    async (question) => {
      const user = await userFixture();

      const details = {
        answered: [],
        level: "basic",
        onboardingId: crypto.randomUUID(),
        purpose: "deep",
      };

      const goal = await goalFixture({
        details: Object.fromEntries(Object.entries(details).filter(([key]) => key !== question)),
        userId: user.id,
      });

      const before = await loadGoalCurriculumInputs(goal.id);
      await prisma.goal.update({ data: { details }, where: { id: goal.id } });
      const after = await loadGoalCurriculumInputs(goal.id);

      if (!before || !after) {
        throw new Error("Expected curriculum inputs");
      }

      const scope = { generalGoal: "Accounting", ownerId: null };

      expect(isAwaitingGraphAnswers({ inputs: before, scope })).toBe(true);
      expect(isAwaitingGraphAnswers({ inputs: after, scope })).toBe(false);

      expect(toScopedGraphPrompt({ inputs: after, scope })).not.toStrictEqual(
        toScopedGraphPrompt({ inputs: before, scope }),
      );
    },
  );

  it("rebuilds an own-material exam for its date, which sizes the graph, without waiting for it", async () => {
    const user = await userFixture();

    const source = await sourceFixture({
      extractedText: "Cell biology notes",
      kind: "upload",
      visibility: "private",
    });

    const goal = await goalFixture({
      details: {
        answered: [],
        level: "basic",
        materialIntent: "exam",
        onboardingId: crypto.randomUUID(),
      },
      kind: "exam",
      userId: user.id,
    });

    await learnerSourceFixture({
      goalId: goal.id,
      origin: "upload",
      sourceId: source.id,
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs) {
      throw new Error("Expected curriculum inputs");
    }

    const scope = { ownerId: user.id };

    expect(inputs.hasMaterial).toBe(true);
    expect(getGraphQuestions({ inputs, scope })).toContain("targetDate");
    expect(isAwaitingGraphAnswers({ inputs, scope })).toBe(false);
  });
});

const learn = { kind: "learn" as const, targetDate: null };

function bounded(details: Record<string, unknown>) {
  return getReferenceSyllabusNeed({ ...learn, details: { breadth: "bounded", ...details } });
}

describe(getReferenceSyllabusNeed, () => {
  it("checks a learn goal against reference syllabi when the learner goes deep or changes careers", () => {
    expect(getReferenceSyllabusNeed({ ...learn, details: { purpose: "deep" } })).toBe("needed");

    expect(getReferenceSyllabusNeed({ ...learn, details: { purpose: "careerChange" } })).toBe(
      "needed",
    );

    expect(getReferenceSyllabusNeed({ ...learn, details: { purpose: "overview" } })).toBe(
      "notNeeded",
    );

    expect(getReferenceSyllabusNeed({ ...learn, details: { purpose: "work" } })).toBe("notNeeded");
  });

  it("never checks a bounded goal against a field's syllabus, unless it turns out a career change", () => {
    expect(bounded({ purpose: "deep" })).toBe("notNeeded");
    expect(bounded({ answered: ["purpose"], onboardingId: crypto.randomUUID() })).toBe("notNeeded");
    expect(bounded({ purpose: "careerChange" })).toBe("needed");
    expect(bounded({ onboardingId: crypto.randomUUID() })).toBe("awaitingPurpose");
  });

  it("waits while onboarding may still ask the purpose, and never for other goals", () => {
    const onboardingId = crypto.randomUUID();

    expect(getReferenceSyllabusNeed({ ...learn, details: { onboardingId } })).toBe(
      "awaitingPurpose",
    );

    expect(
      getReferenceSyllabusNeed({ ...learn, details: { answered: ["purpose"], onboardingId } }),
    ).toBe("notNeeded");

    expect(getReferenceSyllabusNeed({ ...learn, details: {} })).toBe("notNeeded");

    expect(
      getReferenceSyllabusNeed({ details: { purpose: "deep" }, kind: "exam", targetDate: null }),
    ).toBe("notNeeded");
  });
});
