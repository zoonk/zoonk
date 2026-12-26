// Fills the run's database: our invented companies by the real seed, and everything else by the capabilities the pages use.
// Writes world.json: a signed-in state for each person and every screen to look at. `--big` makes the company of 5,000 too.
import { db, eq, foundRow, matching, tables } from "../../../packages/db/src/index";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { auth } from "../../../packages/auth/src/testing";
import { NO_MARKS } from "../../../packages/ai/src/tasks/practice/practice-marks";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { pickScene } from "../../../packages/core/src/practice/scene";
import { requirements } from "../../../packages/core/src/requirements/requirements";
import { saveTeamsChange } from "../../../packages/core/src/teams/access/run-teams-capability";
import { give } from "../../../packages/core/src/teams/giving/give";
import { makeJoinLink } from "../../../packages/core/src/teams/joining/join-links";
import { startPeopleList } from "../../../packages/core/src/teams/joining/people-list";
import { makeInspectorLink } from "../../../packages/core/src/teams/proof/inspector";
import { addPastTraining, startPastTraining } from "../../../packages/core/src/teams/proof/past-training";
import { recordTaught } from "../../../packages/core/src/teams/required/record-taught";
import { addLaw } from "../../../packages/core/src/teams/required/add-law";
import { saveLawPart } from "../../../packages/core/src/teams/required/save-law-part";
import { toColleagueCode } from "../../../packages/core/src/practice/colleague-code";
import { keepOurTrainings } from "../../../packages/core/src/teams/required/keep-our-trainings";
import { seedBigCompany } from "../../../packages/core/scripts/big-company";
import { seedTeams } from "../../../packages/core/src/teams/seed/seed-teams";
import { openStay } from "../../../packages/core/src/teams/people/stays";
import { getNoticeVersion } from "../../../packages/core/src/teams/settings/notice-version";
import { writeCompany } from "../../../packages/core/src/teams/seed/write-company";
import { courseFixture } from "../../../packages/testing/src/fixtures/courses";
import { courseChapterFixture, libraryChapterFixture } from "../../../packages/testing/src/fixtures/library-chapters";
import { chapterLessonFixture, libraryLessonFixture } from "../../../packages/testing/src/fixtures/library-lessons";
import { libraryStepFixture } from "../../../packages/testing/src/fixtures/library-steps";
import { aiOrganizationFixture } from "../../../packages/testing/src/fixtures/orgs";

const BASE = process.env.WALK_BASE ?? "http://localhost:3303";
const now = new Date();
const DAY = 86_400_000;
const iso = (days: number) => new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);
const problems: string[] = [];
const attempt = async <T,>(what: string, run: () => Promise<T>): Promise<T | null> => {
  try { return await run(); } catch (error) {
    problems.push(`${what}: ${String(error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : JSON.stringify(error)).slice(0, 700)}`);
    console.log(`::warning::${problems.at(-1)!.replaceAll("\n", " ")}`);
    return null;
  }
};

await seedTeams(now);
const finch = foundRow(await db.query.teamsCompanies.findFirst({ where: { address: "finch-home" } }));
const org = finch.organizationId;
const everybody = await db.query.teamsPeople.findMany({ where: { organizationId: org } });
const who = Object.fromEntries(everybody.map((p) => [p.name.split(" ")[0]!.toLowerCase(), p]));
const person = (name: string) => { const p = who[name]; if (!p) throw new Error(`Nobody called ${name}`); return p; };
const groups = await db.query.teamsGroups.findMany({ where: { organizationId: org } });
const group = (name: string) => groups.find((g) => g.name === name)!.id;

/** Does what a page's button does, as that person. */
async function act(by: string, capability: any, sent: object, organizationId = org, userId = person(by).userId!) {
  return attempt(`${capability.name} as ${by}`, async () => {
    const outcome = await db.transaction((tx) => saveTeamsChange(tx, { caller: { clientId: "dashboard", organizationId, userId }, capability, sent }), { timeoutMs: 60_000 });
    if (outcome.status !== "ready") throw new Error(JSON.stringify(outcome));
    return outcome.data as any;
  });
}

// Our own courses on the laws, with made-up screens: the real ones aren't in the repository.
const CARDS = ["us-harassment-new-york", "us-shop-violence-new-york", "us-customer-data", "us-phishing-cards", "br-harassment", "br-personal-data"];
await attempt("our courses", async () => {
  const cards = requirements.filter(({ id }) => CARDS.includes(id));
  await keepOurTrainings({ cards });
  const lessons = await db.query.lessons.findMany({ with: { chapters: true }, where: { organization: { slug: "teams-zoonk" } } });
  const SAY = {
    en: { q: "A colleague asks you what to do. What do you say?", r: "Tell them who to talk to today", w: "Tell them to wait until Friday", why: "Waiting makes it harder for whoever it happened to.", no: "Nothing changes by Friday.", t: "Say it the same day", see: "Whoever sees it says so the same day. A phone call is enough." },
    es: { q: "Un compañero te pregunta qué hacer. ¿Qué le dices?", r: "Le dices con quién hablar hoy mismo", w: "Le dices que espere hasta el viernes", why: "Esperar lo hace más difícil para quien lo vivió.", no: "Nada cambia para el viernes.", t: "Dilo el mismo día", see: "Quien lo ve lo dice el mismo día. Basta con una llamada." },
    pt: { q: "Um colega pergunta o que fazer. O que você diz?", r: "Diz com quem falar hoje mesmo", w: "Diz para esperar até sexta", why: "Esperar torna tudo mais difícil para quem passou por isso.", no: "Nada muda até sexta.", t: "Avise no mesmo dia", see: "Quem vê, avisa no mesmo dia. Uma ligação basta." },
  };
  for (const lesson of lessons) {
    const say = SAY[lesson.language as keyof typeof SAY] ?? SAY.en;
    const isTest = lesson.chapters.some(({ position }) => position === 0) === false && lessons.filter((l) => l.homeChapterId === lesson.homeChapterId).every((l) => (l.chapters[0]?.position ?? 0) <= (lesson.chapters[0]?.position ?? 0));
    const check = { content: { basis: null, options: [{ id: "a", isCorrect: true, reason: say.why, text: say.r }, { id: "b", isCorrect: false, reason: say.no, text: say.w }], question: say.q }, kind: "check" as const };
    const steps = isTest ? [check, { ...check, content: { ...check.content, question: `${say.q} ${say.see}` } }] : [{ content: { text: say.see, title: say.t }, kind: "explanation" as const }, check, { ...check, content: { ...check.content, question: `${say.see} ${say.q}` } }];
    for (const [position, step] of steps.entries()) await libraryStepFixture({ ...step, lessonId: lesson.id, position } as never);
  }
  await db.update(tables.lessons).set({ contentStatus: "completed" }).where(matching.lessons({ organization: { slug: "teams-zoonk" } }));
  await keepOurTrainings({ cards });
});

// What a law asks of Finch: one whole and given, one that waits for the company's part, one only a person teaches.
foundRow(await db.update(tables.teamsCompanies).set({ work: ["retail", "selfServiceStore", "forklifts"] }).where(eq(tables.teamsCompanies.organizationId, org)).returning({ organizationId: tables.teamsCompanies.organizationId }));
for (const cardId of ["us-harassment-new-york", "us-customer-data", "us-forklifts"]) await act("maya", addLaw, { cardId });
const lawOf = async (cardId: string) => (await db.query.teamsTrainings.findFirst({ where: { organizationId: org, cardId } }))?.id ?? "";
const harassment = await lawOf("us-harassment-new-york");
const customerData = await lawOf("us-customer-data");
const forklifts = await lawOf("us-forklifts");
await act("maya", saveLawPart, {
  trainingId: harassment, answererId: person("maya").id, otherAnswererId: person("elena").id,
  policy: { language: "en", title: "Respect at work", words: "Nobody at Finch Home is made fun of, touched or threatened, by anybody.\n\nIf it happens to you or in front of you, tell Maya Torres or Elena Petrova the same day, in person or by phone. You can also call the state’s hotline.\n\nNobody loses hours or a job for telling us." },
  words: { reportingChannel: "Maya, extension 12, or Elena in the warehouse. The state’s line is 1-800-427-2773.", workplaces: "The warehouse in Queens, and the shops in Albany and Ithaca." },
});
await act("maya", give, { by: { day: iso(12), kind: "day" }, everyMonths: 12, to: { kind: "everyone" }, what: { kind: "training", trainingId: harassment }, whoeverJoins: true });
await act("maya", recordTaught, { at: "Queens warehouse", by: "Sam Okafor", day: iso(-6), personIds: ["elena", "daniel"].map((n) => person(n).id), trainingId: forklifts });
await act("maya", recordTaught, { at: "Albany shop", by: "Rosa Lind", day: iso(-4), personIds: ["ruth", "grace"].map((n) => person(n).id), trainingId: forklifts });

// In Brazil a certificate is signed on paper: one waits to be printed at the clinic.
const ipe = foundRow(await db.query.teamsCompanies.findFirst({ where: { address: "clinica-ipe" } }));
const ipePeople = await db.query.teamsPeople.findMany({ orderBy: { name: "asc" }, where: { organizationId: ipe.organizationId, leftOn: { isNull: true } } });
const paula = ipePeople.find((p) => p.email.startsWith("ipe-paula"))!, others = ipePeople.filter((p) => p.id !== paula.id).slice(0, 2);
await act("paula", addLaw, { cardId: "br-heights" }, ipe.organizationId, paula.userId!);
const heights = (await db.query.teamsTrainings.findFirst({ where: { organizationId: ipe.organizationId, cardId: "br-heights" } }))?.id ?? "";
await act("paula", saveLawPart, { trainingId: heights, answererId: paula.id, otherAnswererId: others[0]!.id, technicalLead: { name: "Sam Okafor", qualification: "Engenheiro de segurança, CREA-PR 12345" }, words: {} }, ipe.organizationId, paula.userId!);
await act("paula", give, { by: { day: iso(10), kind: "day" }, everyMonths: 24, to: { kind: "everyone" }, what: { kind: "training", trainingId: heights }, whoeverJoins: true }, ipe.organizationId, paula.userId!);
await act("paula", recordTaught, { at: "Telhado da clínica, Curitiba", by: "Sam Okafor", day: iso(-2), personIds: others.map((p) => p.id), trainingId: heights }, ipe.organizationId, paula.userId!);

// Records from before, one list already in and one being read.
const PAST = [["Name", "Training", "Date", "Valid until"], ["Leo Martins", "First aid", "2025-11-03", "2027-11-03"], ["Ruth Adler", "First aid", "2025-11-03", "2027-11-03"], ["Dan Cho", "Fire drill", "2026-02-10", ""]];
const pastIn = await act("maya", startPastTraining, { fileName: "training-2025.csv", sheets: [{ name: null, rows: PAST }] });
if (pastIn) await act("maya", addPastTraining, { listId: pastIn.id, places: { "first aid": null }, answers: {} });
const pastOpen = await act("maya", startPastTraining, { fileName: "drills.csv", sheets: [{ name: null, rows: [PAST[0]!, ["Elena Petrova", "Fire drill", "2026-06-01", ""], ["Dan Cho", "Fire drill", "2026-06-01", ""], ["Marcus Leigh", "Ladder safety", "2026-05-20", ""]] }] });
const inspect = await act("maya", makeInspectorLink, { days: 7, shown: {} });
const join = await act("maya", makeJoinLink, { maxPeople: 20 });
const list = await act("maya", startPeopleList, { fileName: "payroll.csv", sheets: [{ name: null, rows: [["Name", "Email", "Team", "First day"], ["Ivy Stone", "ivy@finch.example", "Shops", iso(3)], ["Dan Cho", "dan.cho@finch.example", "Warehouse", iso(-300)], ["Omar Haddad", "", "Warehouse", iso(-20)], ["Ruth Adler", "ruth@finch.example", "Shops", iso(-405)]] }] });

// Two people wait for a yes, one is away, one has an invitation.
for (const [name, email] of [["Tessa Quinn", "tessa"], ["Bruno Vidal", "bruno"]] as const) {
  await attempt(`${name} waits`, async () => {
    const user = foundRow(await db.insert(tables.users).values({ email: `walk-${email}@zoonk.test`, emailVerified: true, name, username: `walk_${email}` }).returning());
    await db.insert(tables.teamsPeople).values({ organizationId: org, name, email: user.email, userId: user.id, linkId: join?.id ?? null });
  });
}
foundRow(await db.update(tables.teamsPeople).set({ leavesOn: new Date(iso(9)) }).where(eq(tables.teamsPeople.id, person("daniel").id)).returning({ id: tables.teamsPeople.id }));
const invite = randomBytes(32).toString("base64url");
foundRow(await db.update(tables.teamsPeople).set({ userId: null, inviteDigest: createHash("sha256").update(invite).digest("hex"), inviteEndsAt: new Date("2099-01-01") }).where(eq(tables.teamsPeople.id, person("hugo").id)).returning({ id: tables.teamsPeople.id }));

// Somebody whose first day is today, in the team that has a first month.
const newInvite = randomBytes(32).toString("base64url");
await attempt("somebody's first day", async () => {
  const today = new Date(iso(0));
  const ivy = foundRow(await db.insert(tables.teamsPeople).values({ organizationId: org, name: "Ivy Stone", email: "walk-ivy@zoonk.test", approvedAt: now, firstDay: today, inviteDigest: createHash("sha256").update(newInvite).digest("hex"), inviteEndsAt: new Date("2099-01-01") }).returning());
  await db.insert(tables.teamsGroupPeople).values({ organizationId: org, groupId: group("Support"), joinedOn: today, personId: ivy.id });
  await db.transaction((tx) => openStay(tx, { now, organizationId: org, personId: ivy.id }));
});

// What people said and asked.
const training = async (title: string) => db.query.teamsTrainings.findFirst({ with: { editions: true }, where: { organizationId: org, title } }).then(foundRow);
const answering = await training("How we answer customers"), refunds = await training("Refunds after 30 days"), lifting = await training("Safe lifting"), packing = await training("Pack a glass table so it never breaks");
const ago = (days: number) => new Date(now.getTime() - days * DAY);
const dayAgo = (days: number) => new Date(iso(-days));
const answered = await db.query.teamsWorks.findFirst({ where: { trainingId: answering.id, kind: "training", doneOn: { isNotNull: true } } });
await attempt("words about a course", async () => {
  await db.update(tables.teamsWorks).set({ startedOn: dayAgo(5), doneOn: dayAgo(5), trainingVersion: 1 }).where(matching.teamsWorks({ trainingId: answering.id, personId: person("noah").id }));
  const notes = ([["nina", "Real emails we got, not made-up ones."], ["marcus", "A list of the answers I can print and keep by the phone."], ["noah", "It was too long for one day."]] as const).map(([n, words]) => ({ organizationId: org, trainingId: answering.id, kind: "feedback" as const, showsName: false, fromId: person(n).id, toId: answering.keeperId, words, createdAt: ago(6) }));

await db.insert(tables.teamsNotes).values(notes);
  const news = foundRow(await db.insert(tables.teamsAssignments).values({ organizationId: org, trainingId: answering.id, kind: "news", newsVersion: 2, forEveryone: true, whoeverJoins: false, words: "Write back by 2 the same day, not by 4.", createdAt: ago(3), givenById: person("maya").id }).returning());
  const rows = ([["leo", 2], ["nina", 1], ["marcus", null], ["aisha", 2]] as const).map(([n, d]) => ({ organizationId: org, assignmentId: news.id, kind: "news" as const, trainingId: answering.id, personId: person(n).id, doneOn: d === null ? null : dayAgo(d) }));

await db.insert(tables.teamsWorks).values(rows);
});
await attempt("a course to look at again", () => db.update(tables.teamsTrainings).set({ askKeeperOn: dayAgo(1) }).where(eq(tables.teamsTrainings.id, lifting.id)).returning().then(foundRow));
const question = await attempt("a question", () => db.insert(tables.teamsNotes).values({ organizationId: org, kind: "question", fromId: person("carla").id, showsName: false, toId: person("elena").id, trainingId: harassment || answering.id, words: "¿Puedo contarlo sin decir mi nombre?", answerBy: new Date(iso(9)), createdAt: ago(1) }).returning().then(foundRow));
await attempt("an answer to read", () => db.insert(tables.teamsNotes).values({ organizationId: org, kind: "question", fromId: person("nina").id, showsName: true, toId: person("elena").id, trainingId: refunds.id, words: "What if it broke on the way?", answer: "Then it’s ours: money back, whatever the day.", answeredAt: ago(1), createdAt: ago(2) }).returning().then(foundRow));
await attempt("a certificate sent", () => db.insert(tables.teamsImports).values({ organizationId: org, kind: "proofs", rows: { file: `https://files.private.blob.vercel-storage.com/teams-people/${org}-${person("noah").id}/one.jpg`, kind: "certificate", personId: person("noah").id, said: { doneOn: "2026-10-04", givenBy: "Red Cross", title: "First aid", validUntil: "2028-10-04" } } }).returning().then(foundRow));

// Practice: one to go on with, one that ended with its review, one shown, one with a colleague, one by phone.
const sofa = foundRow(await db.query.teamsSituations.findFirst({ where: { organizationId: org } }));
const scene = pickScene({ page: sofaArrivedTorn.page, timesBefore: 0 });
const SAID = ["I’m so sorry. When do you need it by?", "The one on display can be there on Friday, for free."];
const runFor = async (name: string, kind: "ended" | "lost" | "open" | "phone" | "colleague") => {
  const isOver = kind !== "open" && kind !== "colleague", isLost = kind === "lost";
  const run = foundRow(await db.insert(tables.practiceRuns).values({ organizationId: org, userId: person(name).userId!, situationId: sofa.id, mood: isLost ? -4 : isOver ? 5 : 2, channel: kind === "phone" ? "phone" : kind === "colleague" ? "colleague" : "chat", page: { isHard: kind === "phone", language: "en", scene, ...(kind === "colleague" && { side: "answer" }) } as object, ...(isOver && { endedAt: ago(1), ending: "theyLeft", result: { answering: null, counts: true, danger: null, leaves: isLost ? "fedUp" : "agreed", partner: null, review: { knowsTheRest: false, lessons: [], moment: isLost ? 3 : 1, note: isLost ? "She asked for a day and heard a form." : "So you knew Friday would do.", title: isLost ? "She hung up at the form" : "You asked when she needs it", tryThis: "Say the day of the new one in your first sentence." } } }) }).returning());
  if (kind !== "colleague") {
    const lines = [["other", scene.opening, 0], ["person", SAID[0]!, 1], ["other", "By Saturday. My mother’s turning eighty.", 1], ...(isLost ? [["person", "You can fill in our form.", -4], ["other", "A form? Forget it.", -4]] as const : isOver ? [["person", SAID[1]!, 5], ["other", "Okay. Friday, then. Thank you.", 5]] as const : [])] as const;
    if (lines.length > 0) { await db.insert(tables.practiceLines).values(lines.map(([side, words, mood], position) => ({ organizationId: org, userId: person(name).userId!, runId: run.id, side, words, mood, position, ...(side === "person" && { requestId: randomUUID(), marks: { ...NO_MARKS, asked: position === 1, goalsMet: position === 1 ? [0] : isLost ? [1] : [1, 2] } as object }) }))); }
  }
  return run.id;
};
const runs = { ended: await attempt("ended run", () => runFor("nina", "ended")), lost: await attempt("lost run", () => runFor("nina", "lost")), open: await attempt("open run", () => runFor("nina", "open")), phone: await attempt("phone run", () => runFor("marcus", "phone")), colleague: await attempt("colleague run", () => runFor("marcus", "colleague")) };
const shownWords = { how: "agreed", lines: [["other", scene.opening], ["person", SAID[0]!], ["other", "By Saturday. My mother’s turning eighty."], ["person", SAID[1]!], ["other", "Okay. Friday, then. Thank you."]].map(([side, words]) => ({ side, words })), other: scene.person.name, title: scene.title };
const shown = await attempt("shown", () => db.insert(tables.teamsShownPractices).values({ organizationId: org, personId: person("nina").id, situationId: sofa.id, toId: person("leo").id, until: new Date(now.getTime() + 28 * DAY), words: shownWords as object }).returning().then(foundRow));
const shownBack = await attempt("shown and answered", () => db.insert(tables.teamsShownPractices).values({ organizationId: org, personId: person("marcus").id, situationId: sofa.id, toId: person("leo").id, until: new Date(now.getTime() + 28 * DAY), words: shownWords as object, answer: "I’d say the Friday part first. The rest is how I’d do it.", answerLine: 3, answeredAt: ago(1) }).returning().then(foundRow));
const askedToShow = await attempt("asked to show", async () => {
  const given = foundRow(await db.insert(tables.teamsAssignments).values({ organizationId: org, givenById: person("leo").id, kind: "situation", showOne: true, situationId: sofa.id, createdAt: ago(3) }).returning());
  await db.insert(tables.teamsAssignmentTargets).values({ organizationId: org, assignmentId: given.id, personId: person("nina").id });
  const work = foundRow(await db.insert(tables.teamsWorks).values({ organizationId: org, assignmentId: given.id, kind: "situation", personId: person("nina").id, situationId: sofa.id, doneOn: dayAgo(1), startedOn: dayAgo(1), practicedOn: dayAgo(1) }).returning());
  await db.update(tables.practiceRuns).set({ workId: work.id }).where(matching.practiceRuns({ id: { in: [runs.ended, runs.lost].flatMap((id) => id ?? []) } }));
  return work;
});

// A question Marcus missed two days ago.
await attempt("a missed question", async () => {
  const parts = await db.query.teamsOwnParts.findMany({ where: { userId: person("marcus").userId!, doneAt: { isNotNull: true } } });
  const step = await db.query.steps.findFirst({ where: { lessonId: { in: parts.map((p) => p.lessonId) }, kind: "check" } });
  const part = parts.find((p) => p.lessonId === step?.lessonId);
  if (!step || !part) throw new Error("no question of his to miss");
  await db.insert(tables.teamsOwnAnswers).values({ id: randomUUID(), organizationId: org, userId: part.userId, partId: part.id, stepId: step.id, answer: { answer: { kind: "check", optionId: "b" }, score: 0, verdict: "wrong" }, score: 0, createdAt: ago(2) });
});

// Places everybody starts from: a company opened today, one alone in it, and one with no plan.
const junipers = await writeCompany({ address: "juniper-dental", city: "Albany", color: "#2563eb", country: "US", groups: [], languages: ["en"], name: "Juniper Dental", pays: "card", people: [{ email: "juniper-olga@zoonk.test", firstDay: 0, name: "Olga Reis", role: "owns" }], region: "NY", size: 8, timeZone: "America/New_York", work: [] }, { now });
if (process.argv.includes("--big")) await seedBigCompany(now);

// One course of zoonk.com's, for the library.
const chapter = await attempt("a library course", async () => {
  const ai = await aiOrganizationFixture();
  const home = { language: "en", organizationId: ai.id, visibility: "public" as const };
  const course = await courseFixture({ ...home, isPublished: true, slug: `excel-${randomUUID()}`, title: "Excel for everyday work" });
  const made = await libraryChapterFixture({ homeCourseId: course.id, language: "en", organizationId: null, outlineStatus: "completed", title: "Tables that add themselves up", visibility: "public" });
  await courseChapterFixture({ chapterId: made.id, courseId: course.id, position: 0 });
  for (const [position, title] of ["Add a column in one press", "The share of each shop", "A chart people read"].entries()) {
    const lesson = await libraryLessonFixture({ contentStatus: "completed", homeChapterId: made.id, language: "en", organizationId: null, title, visibility: "public" });
    await chapterLessonFixture({ chapterId: made.id, lessonId: lesson.id, position });
  }
  return made;
});

// Lessons nobody can read yet, in an open course of Zoonk's and one of the company's own.
const toCome = await attempt("lessons to come", async () => {
  const ai = await aiOrganizationFixture();
  const make = async (own: boolean, lessons: readonly [string, "pending" | "running" | "failed", string][]) => {
    const organizationId = own ? org : null;
    const visibility = own ? ("private" as const) : ("public" as const);
    const title = own ? "Closing the shop" : "Excel for the shops";
    const course = await courseFixture({ language: "en", organizationId: own ? org : ai.id, visibility, isPublished: !own, slug: `to-come-${randomUUID()}`, title });
    const made = await libraryChapterFixture({ homeCourseId: course.id, language: "en", organizationId, outlineStatus: "completed", title: "First steps", visibility });
    await courseChapterFixture({ chapterId: made.id, courseId: course.id, position: 0 });
    const ids: string[] = [];
    for (const [position, [name, contentStatus, description]] of lessons.entries()) {
      const lesson = await libraryLessonFixture({ contentStatus, contentRunId: contentStatus === "running" ? "run" : null, description, homeChapterId: made.id, language: "en", organizationId, title: name, visibility } as never);
      await chapterLessonFixture({ chapterId: made.id, lessonId: lesson.id, position });
      ids.push(lesson.id);
    }
    const training = foundRow(await db.insert(tables.teamsTrainings).values({ organizationId: org, isOpen: true, state: "ready", title }).returning());
    await db.insert(tables.teamsEditions).values({ organizationId: org, chapterIds: own ? [] : [made.id], courseId: course.id, language: "en", readyAt: now, trainingId: training.id });
    return { ids, trainingId: training.id };
  };
  return {
    own: await make(true, [["Count the till in five minutes", "pending", "Close the day with the right amount in the drawer, and know what to do when it's off."]]),
    zoonks: await make(false, [
      ["Add a column in one press", "pending", "Have Excel add up a column of sales, and check that it took every row."],
      ["The share of each shop", "running", "Turn sales into percentages, so two shops of different sizes can be compared."],
      ["A chart people read", "failed", "Pick the chart that shows what you mean, and take off everything else."],
    ]),
  };
});

/** A session as signing in makes one, on this app's own address. */
async function signIn(email: string) {
  const { id: userId } = foundRow(await db.query.users.findFirst({ where: { email } }));
  if (!(await db.$count(tables.accounts, matching.accounts({ providerId: "credential", userId })))) await db.insert(tables.accounts).values({ accountId: userId, password: "password123", providerId: "credential", userId });
  const { headers } = await auth.api.signInEmail({ body: { email, password: "password123" }, returnHeaders: true });
  return headers.getSetCookie().map((entry) => { const [pair = ""] = entry.split(";"); const at = pair.indexOf("="); return { domain: "localhost", expires: -1, httpOnly: entry.includes("HttpOnly"), name: pair.slice(0, at), path: "/", sameSite: "Lax" as const, secure: false, value: pair.slice(at + 1) }; });
}
const EMAILS: Record<string, string> = { victor: "finch-victor", maya: "finch-maya", leo: "finch-leo", aisha: "finch-aisha", nina: "finch-nina", marcus: "finch-marcus", noah: "finch-noah", elena: "finch-elena", carla: "finch-carla", grace: "finch-grace", daniel: "finch-daniel", tessa: "walk-tessa", paula: "ipe-paula", olga: "juniper-olga", ...(process.argv.includes("--big") && { olive: "oakmere-olive", lena: "oakmere-lena" }) };
const cookies: Record<string, unknown> = {};
for (const [name, email] of Object.entries(EMAILS)) cookies[name] = await attempt(`sign in ${name}`, () => signIn(`${email}@zoonk.test`));

// Everybody read what the company sees, but Grace, so her pages show it first.
await attempt("the notice", async () => {
  const companies = await db.query.teamsCompanies.findMany();
  for (const company of companies) await db.update(tables.teamsPeople).set({ noticeHash: getNoticeVersion(company.noticeLine), noticeReadOn: dayAgo(1) }).where(matching.teamsPeople({ organizationId: company.organizationId, name: { notIn: ["Grace Osei", "Ivy Stone"] } }));
});

const F = "/c/finch-home";
const workOf = async (name: string, trainingId: string) => !trainingId ? undefined : (await db.query.teamsWorks.findFirst({ where: { organizationId: org, personId: person(name).id, trainingId, kind: "training" }, orderBy: { doneOn: "desc" } }))?.id;
const lessonsOf = async (courseId?: string) => (await db.query.chapterLessons.findMany({ orderBy: { position: "asc" }, where: { chapter: { courses: { courseId } } } })).map((l) => l.lessonId);
const proposal = await db.query.teamsProposals.findFirst({ where: { organizationId: org } });
const wrongNote = await db.query.teamsNotes.findFirst({ where: { organizationId: org, kind: "wrong" } });
const path = await db.query.teamsPaths.findFirst({ where: { organizationId: org } });
const proof = await db.query.teamsProofs.findFirst({ orderBy: { createdAt: "desc" }, where: { organizationId: org, source: "here" } });
const ourLesson = await db.query.lessons.findFirst({ where: { organization: { slug: "teams-zoonk" }, language: "en" } });
const [refundsLesson] = await lessonsOf(refunds.editions[0]?.courseId), [liftingLesson] = await lessonsOf(lifting.editions[0]?.courseId), [packingLesson] = await lessonsOf(packing.editions[0]?.courseId);
const ninaWork = await workOf("nina", refunds.id), marcusWork = await workOf("marcus", refunds.id), carlaLaw = await workOf("carla", harassment), ruthLaw = await workOf("grace", harassment);
const code = runs.colleague ? toColleagueCode(runs.colleague) : null;

// Somebody invited where nothing was given yet.
const emptyInvite = randomBytes(32).toString("base64url");
await attempt("an invitation with nothing waiting", async () => {
  const { organizationId } = foundRow(await db.query.teamsCompanies.findFirst({ where: { address: "juniper-dental" } }));
  const team = foundRow(await db.insert(tables.teamsGroups).values({ organizationId, name: "Front desk" }).returning());
  const sam = foundRow(await db.insert(tables.teamsPeople).values({ organizationId, name: "Sam Lee", email: "walk-sam@zoonk.test", approvedAt: now, inviteDigest: createHash("sha256").update(emptyInvite).digest("hex"), inviteEndsAt: new Date("2099-01-01") }).returning());
  await db.insert(tables.teamsGroupPeople).values({ organizationId, groupId: team.id, joinedOn: new Date(iso(0)), personId: sam.id });
});

/** `press`: buttons to press, one after the other, before its picture. */
type Screen = { group: string; name: string; path: string; press?: string[]; who: string | null };
const at = (group: string, name: string, path: string | null | undefined, whoSees: string | null): Screen[] => {
  if (!path || /undefined|null|\/$/u.test(path.replace(/^\/$/, "home"))) { problems.push(`no address for ${name}: ${path}`); return []; }
  return [{ group, name, path, who: whoSees }];
};
const screens: Screen[] = [
  ...at("site", "site-home", "/", null), ...at("site", "site-courses", "/courses", null), ...at("site", "site-practice", "/practice", null), ...at("site", "site-pricing", "/pricing", null), ...at("site", "site-pricing-brl", "/in/brl/pricing", null), ...at("site", "site-privacy", "/privacy", null), ...at("site", "site-terms", "/terms", null), ...at("site", "site-required", "/required", null), ...at("site", "site-law", "/required/us-harassment-new-york", null), ...at("site", "site-your-ai", "/your-ai", null), ...at("site", "site-docs", "/docs", null),
  ...at("try", "try-empty", "/start", null), ...at("try", "try-practice", "/start?need=calm%20angry%20customers", null), ...at("try", "try-course", "/start?need=fold%20napkins%20well", null), ...at("try", "try-lesson", ourLesson && `/start/lesson/${ourLesson.id}`, null), ...at("try", "try-together", "/start/together/sofa-arrived-torn", null), ...at("try", "new-signed-out", "/new", null), ...at("try", "new-company", "/new", "olga"),
  ...at("in", "invitation", `/i/${invite}`, null), ...at("in", "invitation-first-day", `/i/${newInvite}`, null), ...at("in", "invitation-ended", "/i/not-a-real-one", null), ...at("in", "join-link", join?.path, "olga"), ...at("in", "join-ended", "/j/not-a-real-one", null), ...at("in", "waiting", "/waiting", "tessa"), ...at("in", "certificate", proof && `/certificate/${proof.code}`, null), ...at("in", "certificate-unknown", "/certificate/ABCDEF123456", null), ...at("in", "inspect", inspect?.path, null), ...at("in", "missing-page", `${F}/nothing-here`, "maya"),
  ...at("today", "today-owner", F, "victor"), ...at("today", "today-runs", F, "maya"), ...at("today", "today-lead", F, "leo"), ...at("today", "today-learns", F, "nina"), ...at("today", "today-first-week", F, "noah"), ...at("today", "today-notice", F, "grace"), ...at("today", "today-new-company", "/c/juniper-dental", "olga"), ...at("today", "today-nothing", "/c/clinica-ipe", "paula"), ...at("today", "first-month", `${F}/first-month`, "noah"), ...at("today", "team", `${F}/team`, "leo"), ...at("today", "what-they-see", `${F}/what-they-see`, "nina"), ...at("today", "questions", `${F}/questions`, "elena"), ...at("today", "leaving", `${F}/leaving`, "daniel"),
  ...at("courses", "courses-runs", `${F}/courses`, "maya"), ...at("courses", "courses-learns", `${F}/courses`, "nina"), ...at("courses", "courses-new-company", "/c/juniper-dental/courses", "olga"), ...at("courses", "course", `${F}/courses/${answering.id}`, "maya"), ...at("courses", "course-lead", `${F}/courses/${refunds.id}`, "leo"), ...at("courses", "course-people", `${F}/courses/${answering.id}/people`, "maya"), ...at("courses", "course-changes", `${F}/courses/${answering.id}/changes`, "aisha"), ...at("courses", "course-lessons", `${F}/courses/${refunds.id}/draft`, "maya"), ...at("courses", "course-draft", `${F}/courses/${packing.id}/draft`, "aisha"), ...at("courses", "course-lesson", packingLesson && `${F}/courses/${packing.id}/draft/${packingLesson}`, "aisha"), ...at("courses", "course-left-out", `${F}/courses/${packing.id}/left-out`, "aisha"), ...at("courses", "course-still-right", `${F}/courses/${lifting.id}/still-right`, "elena"), ...at("courses", "course-still-right-lesson", liftingLesson && `${F}/courses/${lifting.id}/still-right/${liftingLesson}`, "elena"), ...at("courses", "course-taught", `${F}/courses/${lifting.id}/taught`, "maya"), ...at("courses", "course-try-lesson", packingLesson && `${F}/courses/${packing.id}/try/${packingLesson}`, "aisha"),
  ...at("courses", "documents", `${F}/courses/documents`, "maya"), ...at("courses", "documents-empty", "/c/juniper-dental/courses/documents", "olga"), ...at("courses", "document", `${F}/courses/documents/${(await db.query.brandDocuments.findFirst({ where: { organizationId: org, title: { like: "Packing%" } } }))?.id}?page=3`, "maya"), ...at("courses", "library", `${F}/courses/library`, "maya"), ...at("courses", "library-chapter", chapter && `${F}/courses/library/${chapter.id}`, "maya"), ...at("courses", "course-new", `${F}/courses/new`, "maya"), ...at("courses", "course-new-ai", `${F}/courses/new/your-ai`, "maya"), ...at("courses", "note", wrongNote && `${F}/courses/notes/${wrongNote.id}`, "elena"), ...at("courses", "paths", `${F}/courses/path`, "maya"), ...at("courses", "path", path && `${F}/courses/path/${path.id}`, "maya"), ...at("courses", "my-certificates", `${F}/courses/certificates`, "leo"), ...at("courses", "approve", proposal && `${F}/approve/${proposal.id}`, "maya"),
  ...at("learn", "given", ninaWork && `${F}/learn/${ninaWork}`, "nina"), ...at("learn", "lesson", ninaWork && `${F}/learn/${ninaWork}/${refundsLesson}`, "nina"), ...at("learn", "given-law", carlaLaw && `${F}/learn/${carlaLaw}`, "carla"), ...at("learn", "finish", ruthLaw && `${F}/finish/${ruthLaw}`, "grace"), ...at("learn", "again", `${F}/again`, "marcus"), ...at("learn", "to-come", toCome && `${F}/learn/${toCome.zoonks.trainingId}/${toCome.zoonks.ids[0]}`, "noah"), ...at("learn", "to-come-writing", toCome && `${F}/learn/${toCome.zoonks.trainingId}/${toCome.zoonks.ids[1]}`, "noah"), ...at("learn", "to-come-failed", toCome && `${F}/learn/${toCome.zoonks.trainingId}/${toCome.zoonks.ids[2]}`, "noah"), ...at("learn", "to-come-own", toCome && `${F}/learn/${toCome.own.trainingId}/${toCome.own.ids[0]}`, "noah"), ...at("learn", "add-certificate", `${F}/add-certificate`, "nina"),
  ...at("people", "people", `${F}/people`, "maya"), ...at("people", "people-new-company", "/c/juniper-dental/people", "olga"), ...at("people", "person", `${F}/people/${person("nina").id}`, "leo"), ...at("people", "person-month", `${F}/people/${person("noah").id}/first-month`, "leo"), ...at("people", "teams", `${F}/people/teams`, "maya"), ...at("people", "team-page", `${F}/people/teams/${group("Support")}`, "maya"), ...at("people", "people-waiting", `${F}/people/waiting`, "maya"), ...at("people", "people-add", `${F}/people/add`, "maya"), ...at("people", "people-found", list && `${F}/people/add/${list.id}`, "maya"), ...at("people", "people-link", `${F}/people/link`, "maya"), ...at("people", "send", `${F}/send?training=${answering.id}`, "maya"),
  ...at("practice", "practice-learns", `${F}/practice`, "nina"), ...at("practice", "practice-runs", `${F}/practice`, "maya"), ...at("practice", "practice-new-company", "/c/juniper-dental/practice", "olga"), ...at("practice", "practice-start", `${F}/practice/${sofa.id}`, "nina"), ...at("practice", "practice-run", runs.open && `${F}/practice/run/${runs.open}`, "nina"), ...at("practice", "practice-ended", runs.ended && `${F}/practice/run/${runs.ended}`, "nina"), ...at("practice", "practice-lost", runs.lost && `${F}/practice/run/${runs.lost}`, "nina"), ...at("practice", "practice-ended-call", runs.phone && `${F}/practice/run/${runs.phone}`, "marcus"), ...at("practice", "practice-show", runs.ended && `${F}/practice/run/${runs.ended}/show`, "nina"), ...at("practice", "practice-shown", shownBack && `${F}/practice/shown/${shownBack.id}`, "marcus"), ...at("practice", "practice-to-me", shown && `${F}/practice/to-me/${shown.id}`, "leo"), ...at("practice", "practice-pick", askedToShow && `${F}/practice/pick/${askedToShow.id}`, "nina"), ...at("practice", "situation", `${F}/practice/situation/${sofa.id}`, "maya"), ...at("practice", "practice-make", `${F}/practice/make`, "maya"), ...at("practice", "practice-own", `${F}/practice/own`, "nina"), ...at("practice", "practice-together", `${F}/practice/together`, "nina"), ...at("practice", "practice-colleague", `${F}/practice/${sofa.id}/colleague`, "nina"), ...at("practice", "practice-colleague-code", code && `${F}/together/${code}`, "nina"),
  ...at("required", "required", `${F}/required`, "maya"), ...at("required", "required-new-company", "/c/juniper-dental/required", "olga"), ...at("required", "requirement", harassment && `${F}/required/${harassment}`, "maya"), ...at("required", "requirement-not-ready", customerData && `${F}/required/${customerData}`, "maya"), ...at("required", "requirement-in-person", forklifts && `${F}/required/${forklifts}`, "maya"), ...at("required", "requirement-change", harassment && `${F}/required/${harassment}/change`, "maya"), ...at("required", "requirement-taught", forklifts && `${F}/required/${forklifts}/taught`, "maya"), ...at("required", "required-laws", `${F}/required/laws`, "maya"), ...at("required", "required-laws-br", "/c/clinica-ipe/required/laws", "paula"), ...at("required", "course-certificates", `${F}/courses/certificates`, "maya"), ...at("people", "people-left", `${F}/people/left`, "maya"), ...at("people", "what-they-see", `${F}/what-they-see`, "nina"), ...at("required", "law", `${F}/required/law/us-phishing-cards`, "maya"), ...at("required", "law-lesson", `${F}/required/law/us-phishing-cards/lessons/1`, "maya"), ...at("required", "requirement-paper", heights && `/c/clinica-ipe/required/${heights}`, "paula"), ...at("required", "sheets", heights && `/c/clinica-ipe/sheets/${heights}`, "paula"), ...at("required", "past", `${F}/required/past`, "maya"), ...at("required", "past-list", pastOpen && `${F}/required/past/${pastOpen.id}`, "maya"), ...at("required", "check-certificates", `${F}/required/certificates`, "maya"), ...at("required", "inspector", `${F}/required/inspector`, "maya"), ...at("required", "proof", `${F}/proof`, "maya"),
  ...at("settings", "results", `${F}/results`, "maya"), ...at("settings", "results-new-company", "/c/juniper-dental/results", "olga"), ...at("settings", "settings", `${F}/settings`, "victor"), ...["company", "roles", "roles/leads", "signing-in", "own-courses", "notice", "hours", "ai", "billing", "data", "history"].flatMap((place) => at("settings", `settings-${place.replace("/", "-")}`, `${F}/settings/${place}`, "victor")),
];
for (const [name, path, press] of [["my-language", F, ["Nina Park", "Language"]], ["practice-play-part", code && `${F}/together/${code}`, ["Start"]]] as const) screens.push(...at("pressed", name, path, "nina").map((screen) => ({ ...screen, press: [...press] })));
screens.push(...at("in", "invitation-nothing", `/i/${emptyInvite}`, null));
const facts = { finch: org, answering: answering.id, refunds: refunds.id, lifting: lifting.id, harassment, sofa: sofa.id, runs, join: join?.path, inspect: inspect?.path, invite, newInvite, proofCode: proof?.code, work: { ninaWork, marcusWork, carlaLaw }, answered: answered?.id, people: Object.fromEntries(Object.entries(who).map(([n, p]) => [n, p.id])), groups: Object.fromEntries(groups.map((g) => [g.name, g.id])), question: question?.id, hasJuniper: junipers !== null };
writeFileSync(process.env.WALK_WORLD ?? "world.json", JSON.stringify({ base: BASE, cookies, facts, problems, screens }, null, 1));
console.log(`${screens.length} screens, ${Object.keys(cookies).length} people`);
process.exit(0);
