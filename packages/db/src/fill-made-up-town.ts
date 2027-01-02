import { Client } from "pg";
import { giveDatabaseToAppRole } from "./app-role";
import { requireCheckoutDatabase } from "./checkout-database";
import { currentCheckout, getLocalDatabaseUrl } from "./local-database";

/**
 * One town with 50 schools, 20,000 students and a year behind them, in a database of its own, to time a
 * school's pages on. Everyone in it is a number. The first school has a real year's answers, about 2,400
 * a student; the others have enough to be in the way.
 */
const TEMPLATE_URL = requireCheckoutDatabase(getLocalDatabaseUrl("test"), currentCheckout());
const TOWN_URL = TEMPLATE_URL.replace(/_test$/u, "_town");

/** Ids in the order they're made, as the database's own are, so indexes grow as they would. */
const ID = `
  CREATE FUNCTION pg_temp.id(kind INT, n BIGINT) RETURNS UUID LANGUAGE sql IMMUTABLE AS $$
    SELECT (lpad(to_hex(kind), 8, '0') || '-0000-7000-8000-' || lpad(to_hex(n), 12, '0'))::uuid
  $$`;

const YEAR = { ends: "2026-12-18", starts: "2026-02-02" };

const TERMS = [
  { ends: "2026-04-17", starts: YEAR.starts },
  { ends: "2026-07-03", starts: "2026-04-18" },
  { ends: "2026-09-25", starts: "2026-07-20" },
  { ends: YEAR.ends, starts: "2026-09-26" },
];

const FIRST_GRADE = 6;
const GRADES = 4;
const FIRST_AGE = 11;
const SUBJECTS = 5;
const SCHOOL_DAYS = 5;

/** A year's own rules, as short as they can be: grades 6 to 9, marks from 0 to 10 and four terms. */
const RULES = JSON.stringify({
  ...YEAR,
  areas: [],
  attendance: {
    codes: [
      { key: "present", label: { en: "Here" }, meaning: "present", short: "P" },
      { key: "late", label: { en: "Late" }, meaning: "late", short: "L" },
      { key: "excused", label: { en: "Excused" }, meaning: "excused", short: "E" },
      { key: "unexcused", label: { en: "Away" }, meaning: "unexcused", short: "A" },
    ],
    minimums: [{ over: "year", share: 0.75 }],
    taken: [{ every: "day" }],
    warnAt: { share: 0.5 },
  },
  curricula: [],
  days: [],
  holidays: [],
  languages: ["en"],
  minimums: [],
  passing: [{ by: "subject", kind: "marks" }],
  place: "BR",
  reportCard: { every: "term", shows: [] },
  scales: [{ better: "higher", key: "ten", kind: "number", max: 10, min: 0, pass: 6, step: 0.1 }],
  stages: [
    {
      grades: Array.from({ length: GRADES }, (_, index) => ({
        age: FIRST_AGE + index,
        key: String(FIRST_GRADE + index),
        name: { en: `Grade ${FIRST_GRADE + index}` },
        short: String(FIRST_GRADE + index),
      })),
      key: "middle",
      name: { en: "Middle school" },
    },
  ],
  subjects: Array.from({ length: SUBJECTS }, (_, index) => ({
    key: `subject-${index}`,
    name: { en: `Subject ${index}` },
  })),
  terms: TERMS.map((term, index) => ({
    ...term,
    key: String(index + 1),
    name: { en: `Term ${index + 1}` },
    weight: 1,
  })),
  undatedHolidays: [],
  week: Array.from({ length: SCHOOL_DAYS }, (_, index) => index + 1),
  words: {},
});

const PEOPLE = `
  INSERT INTO organizations (id, name, slug, kind)
    SELECT pg_temp.id(1, s), 'School ' || s, 'town-school-' || s, 'school' FROM generate_series(0, 50) s;
  INSERT INTO schools (id, name, kind, place, time_zone, confirmed_at, settings, parent_id)
    SELECT pg_temp.id(1, s), 'School ' || s, CASE WHEN s = 0 THEN 'network'::"SchoolKind" ELSE 'school' END,
      'BR', 'America/Sao_Paulo', now(), '{}', CASE WHEN s > 0 THEN pg_temp.id(1, 0) END
    FROM generate_series(0, 50) s;
  INSERT INTO subscriptions (plan, provider, reference_id, status, period_start, period_end)
    VALUES ('schoolAndLessons', 'zoonk', pg_temp.id(1, 0), 'active', '2026-01-01', '2099-01-01');
  INSERT INTO school_years (id, school_id, name, starts_on, ends_on, state, rules)
    SELECT pg_temp.id(2, s), pg_temp.id(1, s), '2026', '${YEAR.starts}', '${YEAR.ends}', 'open', '${RULES}' FROM generate_series(1, 50) s;
  INSERT INTO school_classes (id, school_id, year_id, name, grade_keys)
    SELECT pg_temp.id(3, c), pg_temp.id(1, c / 16 + 1), pg_temp.id(2, c / 16 + 1), 'Class ' || c % 16, ARRAY[(6 + c % 16 / 4)::text]
    FROM generate_series(0, 799) c;
  INSERT INTO class_subjects (id, school_id, class_id, subject_key)
    SELECT pg_temp.id(4, c * 5 + k), pg_temp.id(1, c / 16 + 1), pg_temp.id(3, c), 'subject-' || k
    FROM generate_series(0, 799) c, generate_series(0, 4) k;

  -- The first class of each school has 40 students, the second 10, and the others 25.
  CREATE TEMP TABLE students AS
    SELECT n, n / 400 + 1 AS s, (n / 400) * 16 + CASE WHEN n % 400 < 40 THEN 0 WHEN n % 400 < 50 THEN 1 ELSE 2 + (n % 400 - 50) / 25 END AS c
    FROM generate_series(0, 19999) n;

  INSERT INTO school_people (id, school_id, given_name, family_name, search_name)
    SELECT pg_temp.id(5, n), pg_temp.id(1, s), 'Student ' || n, 'Family ' || n, 'student ' || n FROM students
    UNION ALL SELECT pg_temp.id(6, n), pg_temp.id(1, s), 'Adult ' || n, 'Family ' || n, 'adult ' || n FROM students
    UNION ALL SELECT pg_temp.id(7, t), pg_temp.id(1, t / 21 + 1), 'Staff ' || t, 'Of school', 'staff ' || t FROM generate_series(0, 1049) t;
  INSERT INTO enrollments (id, school_id, person_id, class_id, grade_key, number, starts_on)
    SELECT pg_temp.id(8, n), pg_temp.id(1, s), pg_temp.id(5, n), pg_temp.id(3, c), (6 + c % 16 / 4)::text,
      row_number() OVER (PARTITION BY c ORDER BY n), '2026-02-02' FROM students;
  INSERT INTO guardians (school_id, child_id, adult_id, relation, may_see, gets_messages)
    SELECT pg_temp.id(1, s), pg_temp.id(5, n), pg_temp.id(6, n), 'mother', true, true FROM students;

  -- Staff 0 of a school is its principal. The other 20 each teach one subject in four classes.
  INSERT INTO school_roles (school_id, person_id, role, reach, starts_at)
    SELECT pg_temp.id(1, t / 21 + 1), pg_temp.id(7, t), 'principal', 'school', '2026-01-01' FROM generate_series(0, 1049, 21) t;
  INSERT INTO school_roles (school_id, person_id, role, reach, class_subject_id, starts_at)
    SELECT pg_temp.id(1, s + 1), pg_temp.id(7, s * 21 + 1 + k * 4 + c / 4), 'teacher', 'classSubject', pg_temp.id(4, (s * 16 + c) * 5 + k), '2026-01-01'
    FROM generate_series(0, 49) s, generate_series(0, 15) c, generate_series(0, 4) k`;

const DAYS = `
  CREATE TEMP TABLE days AS
    SELECT row_number() OVER (ORDER BY d) - 1 AS i, d::date AS day
    FROM generate_series('2026-02-02'::date, '2026-11-27'::date, '1 day') d
    WHERE extract(isodow FROM d) < 6 LIMIT 200;

  INSERT INTO attendance_rolls (id, school_id, class_id, day, expected, taken_at)
    SELECT pg_temp.id(9, c * 200 + i), pg_temp.id(1, c / 16 + 1), pg_temp.id(3, c), day, expected, day + time '10:45'
    FROM (SELECT c, array_agg(pg_temp.id(8, n)) AS expected FROM students GROUP BY c) classes CROSS JOIN days;

  -- One mark in 18: 5 in 100 away, and late now and then.
  INSERT INTO attendance_marks (id, school_id, class_id, roll_id, enrollment_id, meaning, code)
    SELECT pg_temp.id(10, n * 200 + i), pg_temp.id(1, s), pg_temp.id(3, c), pg_temp.id(9, c * 200 + i), pg_temp.id(8, n),
      CASE WHEN (n + i) % 4 = 0 THEN 'late' ELSE 'unexcused' END::"AttendanceMeaning",
      CASE WHEN (n + i) % 4 = 0 THEN 'late' ELSE 'unexcused' END
    FROM students CROSS JOIN days WHERE (n * 7 + i * 11) % 18 = 0`;

const MARKS = `
  INSERT INTO mark_columns (id, school_id, class_id, class_subject_id, term_key, key, title)
    SELECT pg_temp.id(11, k * 12 + m), pg_temp.id(1, k / 80 + 1), pg_temp.id(3, k / 5), pg_temp.id(4, k), (m / 3 + 1)::text, 'task-' || m, 'Task ' || m
    FROM generate_series(0, 3999) k, generate_series(0, 11) m;
  INSERT INTO marks (id, school_id, class_id, column_id, enrollment_id, number)
    SELECT pg_temp.id(12, n * 60 + k * 12 + m), pg_temp.id(1, s), pg_temp.id(3, c), pg_temp.id(11, (c * 5 + k) * 12 + m), pg_temp.id(8, n), (n + k + m) % 11
    FROM students, generate_series(0, 4) k, generate_series(0, 11) m;
  INSERT INTO term_results (id, school_id, class_id, enrollment_id, class_subject_id, term_key, calculated, present, closed_at)
    SELECT pg_temp.id(13, n * 20 + k * 4 + t), pg_temp.id(1, s), pg_temp.id(3, c), pg_temp.id(8, n), pg_temp.id(4, c * 5 + k), (t + 1)::text,
      jsonb_build_object('value', (n + k + t) % 11), '{}', (ARRAY['${TERMS.map(({ ends }) => ends).join("','")}'])[t + 1]::timestamp
    FROM students, generate_series(0, 4) k, generate_series(0, 3) t`;

/** 30 pieces of work a subject in the first school, and 5 in the others. */
const WORK = `
  INSERT INTO assignments (id, school_id, class_id, class_subject_id, kind, title, lesson_id, lesson_version, content, given_by_id, enrollment_ids, due_at, created_at)
    SELECT pg_temp.id(14, k * 30 + a), pg_temp.id(1, k / 80 + 1), pg_temp.id(3, k / 5), pg_temp.id(4, k), 'lesson', 'Lesson ' || a, pg_temp.id(20, a), 1,
      jsonb_build_object('questions', (SELECT jsonb_agg(jsonb_build_object('id', q, 'text', repeat('What is shown here? ', 40))) FROM generate_series(1, 16) q)),
      pg_temp.id(7, (k / 80) * 21 + 1), '{}', '2026-02-02'::timestamp + a * interval '9 days', '2026-02-02'::timestamp + a * interval '9 days'
    FROM generate_series(0, 3999) k, generate_series(0, 29) a WHERE k < 80 OR a < 5;
  INSERT INTO works (id, school_id, class_id, assignment_id, enrollment_id, person_id, state, seconds, file_urls, finished_at)
    SELECT pg_temp.id(15, n * 150 + k * 30 + a), pg_temp.id(1, s), pg_temp.id(3, c), pg_temp.id(14, (c * 5 + k) * 30 + a), pg_temp.id(8, n), pg_temp.id(5, n),
      'finished', 420, '{}', '2026-02-03'::timestamp + a * interval '9 days'
    FROM students, generate_series(0, 4) k, generate_series(0, 29) a WHERE s = 1 OR a < 5`;

const ANSWERS = `
  INSERT INTO work_answers (id, school_id, assignment_id, work_id, person_id, skill_id, question_key, answer, via, verdict, submission_id, answered_at)
    SELECT pg_temp.id(16, (n * 150 + k * 30 + a) * 16 + q), pg_temp.id(1, s), pg_temp.id(14, (c * 5 + k) * 30 + a), pg_temp.id(15, n * 150 + k * 30 + a), pg_temp.id(5, n),
      pg_temp.id(21, (c % 16 / 4) * 60 + k * 12 + (a + q) % 12), 'question-' || a || '-' || q, jsonb_build_object('option', 'option-' || (n + q) % 4), 'screen',
      CASE WHEN (n * 3 + q) % 97 = 0 THEN 'waiting' WHEN (n + a + q) % 4 = 0 THEN 'wrong' ELSE 'right' END::"AnswerVerdict",
      uuidv7(), '2026-02-03'::timestamp + a * interval '9 days'
    FROM students, generate_series(0, 4) k, generate_series(0, 29) a, generate_series(0, 15) q
    WHERE s = 1 OR (a < 5 AND q < 4)`;

const MESSAGES = `
  INSERT INTO school_messages (id, school_id, words, language, about_id, created_at)
    SELECT pg_temp.id(18, n * 10 + m), pg_temp.id(1, s), 'Student ' || n || ' did not arrive today. Do you know why?', 'pt', pg_temp.id(5, n), '2026-02-10'::timestamp + m * interval '28 days'
    FROM students, generate_series(0, 9) m;
  INSERT INTO message_deliveries (id, school_id, message_id, person_id, state, created_at)
    SELECT pg_temp.id(19, n * 10 + m), pg_temp.id(1, s), pg_temp.id(18, n * 10 + m), pg_temp.id(6, n), 'sent', '2026-02-10'::timestamp + m * interval '28 days'
    FROM students, generate_series(0, 9) m`;

/** Every school's counts for a town's Results, as long as a real year's: ten months, twelve skills a subject, and how much was done. */
const TALLIES = `
  INSERT INTO result_tallies (school_id, grade_key, subject_key, month, about, about_key, students, asked, "right")
    SELECT pg_temp.id(1, s), (6 + g)::text, 'subject-' || k, ('2026-02-01'::date + m * interval '1 month')::date,
      CASE WHEN q = 0 THEN 'whole' ELSE 'skill' END::"ResultTallyAbout",
      CASE WHEN q = 0 THEN '' ELSE pg_temp.id(21, g * 60 + k * 12 + q - 1)::text END,
      100, CASE WHEN q = 0 THEN 6000 ELSE 500 END, CASE WHEN q = 0 THEN 3600 ELSE 300 END + (s * 7 + g * 5 + m * 3 + q) % 150
    FROM generate_series(1, 50) s, generate_series(0, 3) g, generate_series(0, 4) k, generate_series(0, 9) m, generate_series(0, 12) q;
  INSERT INTO result_tallies (school_id, grade_key, subject_key, month, about, students, enrolled, done)
    SELECT pg_temp.id(1, s), (6 + g)::text, 'subject-' || k, ('2026-02-01'::date + m * interval '1 month')::date, 'use',
      60 + (s * 7 + g * 5 + k * 3 + m) % 40, 100, 300 + (s * 11 + g + k + m) % 500
    FROM generate_series(1, 50) s, generate_series(0, 3) g, generate_series(0, 4) k, generate_series(0, 9) m`;

async function connect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

async function makeEmptyTown(): Promise<void> {
  const template = new URL(TEMPLATE_URL).pathname.slice(1);
  const town = new URL(TOWN_URL).pathname.slice(1);
  const server = await connect(TEMPLATE_URL.replace(template, "postgres"));

  await server.query(`DROP DATABASE IF EXISTS ${server.escapeIdentifier(town)} WITH (FORCE)`);

  await server.query(
    `CREATE DATABASE ${server.escapeIdentifier(town)} TEMPLATE ${server.escapeIdentifier(template)}`,
  );

  await server.end();
}

await makeEmptyTown();
const client = await connect(TOWN_URL);

// Every row here points where it should by how it's made, and checking each would take most of the time.
await client.query("SET session_replication_role = replica; SET synchronous_commit = off");

/** Each part names rows of the ones before it. */
const PARTS = [
  ["ids", ID],
  ["people", PEOPLE],
  ["days", DAYS],
  ["marks", MARKS],
  ["work", WORK],
  ["answers", ANSWERS],
  ["tallies", TALLIES],
  ["messages", MESSAGES],
] as const;

for (const [name, sql] of PARTS) {
  const started = performance.now();
  // oxlint-disable-next-line no-await-in-loop -- One after another, as `PARTS` says.
  await client.query(sql);
  process.stdout.write(`${name} ${Math.round(performance.now() - started)} ms\n`);
}

await client.query("VACUUM ANALYZE");
await client.end();
await giveDatabaseToAppRole({ test: true, url: TOWN_URL });
process.stdout.write("The town is ready for the app.\n");
