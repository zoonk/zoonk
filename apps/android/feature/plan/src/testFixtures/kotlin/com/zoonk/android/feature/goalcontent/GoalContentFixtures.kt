package com.zoonk.android.feature.goalcontent

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AreaPractice
import com.zoonk.api.models.AreaPracticeInput
import com.zoonk.api.models.PathGoalChapter
import com.zoonk.api.models.PathSyllabus
import java.util.Locale
import java.util.UUID

const val GOAL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01"
const val SESSION = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a03"
const val BLOCK = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a04"

/** A chapter id per position, so a fixture's links say which chapter they open. */
internal fun chapterId(position: Int) = "c0000000-0000-4000-8000-%012d".format(Locale.ROOT, position)

internal fun lessonId(position: Int) = "10000000-0000-4000-8000-%012d".format(Locale.ROOT, position)

fun chapter(
    position: Int,
    title: String,
    state: String = "upcoming",
    done: Int = 0,
    total: Int = 4,
    known: Boolean = false,
    writing: Boolean = false,
    far: Boolean = false,
    plannedLessons: Int? = null,
    nextDate: String? = null,
    skillId: String? = null,
) = """
    {"chapterId":${if (writing) "null" else "\"${chapterId(position)}\""},"far":$far,"known":$known,
     "lessonsDone":$done,"lessonsTotal":$total,"nextDate":${nextDate?.let { "\"$it\"" } ?: "null"},
     "plannedLessons":${plannedLessons ?: "null"},"position":$position,"skillId":${skillId?.let { "\"$it\"" } ?: "null"},
     "state":"$state","title":"$title","writing":$writing}
    """.trimIndent()

private val natureChapters =
    listOf(
        chapter(1, "Motion and forces", state = "done", done = 4),
        chapter(2, "Energy", state = "done", done = 0, known = true),
        chapter(3, "Waves and sound", state = "current", done = 2, total = 5, nextDate = "2026-10-29"),
        chapter(4, "Electricity", nextDate = "2026-11-03"),
        chapter(5, "Atoms and the periodic table", nextDate = "2026-11-06"),
        chapter(6, "Chemical reactions", nextDate = "2026-11-10"),
        chapter(7, "Cells", nextDate = "2026-11-13"),
        chapter(8, "Genetics", nextDate = "2026-11-17"),
        chapter(
            9,
            "Ecology",
            writing = true,
            far = true,
            plannedLessons = 6,
            nextDate = "2027-01-11",
            skillId = "50000000-0000-4000-8000-000000000009",
        ),
    )

private val natureTopics =
    """
    {"chapters":[${natureChapters[0]}],"frequency":"high","heading":"Physics","name":"1 Mechanics","nextDate":null,"notPlannedReason":null,"status":"studied"},
    {"chapters":[${natureChapters[0]}],"frequency":null,"heading":"Physics","name":"1.1 Kinematics","nextDate":null,"notPlannedReason":null,"status":"studied"},
    {"chapters":[${natureChapters[1]}],"frequency":null,"heading":"Physics","name":"1.2 Energy and work","nextDate":null,"notPlannedReason":null,"status":"known"},
    {"chapters":[${natureChapters[2]}],"frequency":"high","heading":"Physics","name":"2 Waves","nextDate":"2026-10-29","notPlannedReason":null,"status":"inProgress"},
    {"chapters":[${natureChapters[3]}],"frequency":null,"heading":"Physics","name":"3 Electricity","nextDate":"2026-11-03","notPlannedReason":null,"status":"toStudy"},
    {"chapters":[${natureChapters[4]}],"frequency":null,"heading":"Chemistry","name":"4 Atomic structure","nextDate":"2026-11-06","notPlannedReason":null,"status":"toStudy"},
    {"chapters":[],"frequency":"low","heading":"Chemistry","name":"5 Radioactivity","nextDate":null,"notPlannedReason":"pastBasics","status":"notPlanned"},
    {"chapters":[${natureChapters[6]}],"frequency":null,"heading":"Biology","name":"6 Cells","nextDate":"2026-11-13","notPlannedReason":null,"status":"toStudy"}
    """.trimIndent()

private val natureSubject =
    """
    {"areas":["Natural sciences"],"chapters":[${natureChapters.joinToString(",")}],"displayWeight":null,
     "group":"Day 2","imageUrl":null,"key":"natural-sciences","lessonsDone":6,"lessonsKnown":4,"lessonsTotal":40,
     "mastery":{"answered":8,"correct":6},
     "covers":[],"matrix":["Competency 1 – Understand the natural sciences and their technologies","H1 - Recognize physical phenomena in everyday situations","H2 - Relate energy to its transformations","Competency 2 – Apply scientific methods","H3 - Interpret experiment data","Competency 3 – Weigh the environment's balance"],
     "name":"Natural sciences and their technologies","nextDate":"2026-10-29","notPlannedReason":null,"preparation":0.42,
     "questions":45,"share":0.25,"sharedWith":[],"shortName":"Natural sciences","source":"notice",
     "topicFrequencySource":{"basis":"ENEM 2009–2024","title":null,"url":"https://www.qconcursos.com/enem"},
     "topics":[$natureTopics],"topicsKnown":1,"topicsStudied":2}
    """.trimIndent()

private val spanishSubject =
    """
    {"areas":["Spanish"],"chapters":[],"displayWeight":null,"group":"Day 1","imageUrl":null,"key":"spanish",
     "lessonsDone":0,"lessonsKnown":0,"lessonsTotal":0,"mastery":null,"covers":[],"matrix":[],"name":"Spanish","nextDate":null,
     "notPlannedReason":"skipped","preparation":null,"questions":5,"share":0.03,"sharedWith":[],"shortName":"Spanish","source":"notice",
     "topicFrequencySource":null,"topics":[],"topicsKnown":null,"topicsStudied":null}
    """.trimIndent()

/** The written part's points over its two questions, how its answers move, and each answer. */
private val writtenEssay =
    """
    {"points":{"name":"Essay","max":100,"minimum":{"unit":"points","value":50},"range":{"low":54,"high":61},"standing":"overlaps",
      "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":17,"high":19},
        "writingTask":{"lines":30,"points":30,"number":1,"total":2,"distinctLines":true}},
       {"key":"long","name":"60-line question","max":70,"range":{"low":37,"high":42},
        "writingTask":{"lines":60,"points":70,"number":2,"total":2,"distinctLines":true}}]},
     "questions":2,"minutes":210,"share":0.5,"scale":"points","decimals":0,
     "trend":[{"date":"2026-11-02","contentShare":0.48,"presentationShare":0.6,"errors":7},
      {"date":"2026-11-08","contentShare":0.55,"presentationShare":0.7,"errors":5},
      {"date":"2026-11-14","contentShare":0.6,"presentationShare":0.72,"errors":4},
      {"date":"2026-11-19","contentShare":0.64,"presentationShare":0.75,"errors":3}],
     "answers":[{"attemptId":"00000000-0000-4000-8000-0000000000c1","date":"2026-11-19","lines":30,"range":{"low":17,"high":19},
       "latestRewrite":{"range":{"low":21,"high":21},"decimals":0},
       "taskKey":"short","title":"Transparency and access to information","versions":2,"estimatedLines":25,"decimals":0},
      {"attemptId":"00000000-0000-4000-8000-0000000000c2","date":"2026-11-14","lines":60,"range":{"low":37,"high":42},
       "taskKey":"long","title":"Accountability of public managers","versions":1,"estimatedLines":52,"decimals":0},
      {"attemptId":"00000000-0000-4000-8000-0000000000c3","date":"2026-11-12","lines":30,"range":null,"criteria":{"complete":2,"total":4},
       "taskKey":"short","title":"Internal and external control","versions":1,"estimatedLines":6,"unit":"drill"}],
     "writeActions":[{"taskKey":"short","availability":{"status":"available"}}]}
    """.trimIndent()

private val essaySubject =
    """
    {"areas":["Essay"],"chapters":[${chapter(1, "Writing the argument", state = "current", done = 1, total = 3)}],"displayWeight":null,
     "group":"Day 1","imageUrl":null,"key":"essay","lessonsDone":1,"lessonsKnown":0,"lessonsTotal":3,"mastery":null,"covers":[],"matrix":[],
     "name":"Essay","nextDate":"2026-10-30","notPlannedReason":null,"preparation":0.2,"questions":null,"share":null,
     "sharedWith":[],"shortName":"Essay","source":"notice","topicFrequencySource":null,"topics":[],"topicsKnown":null,"topicsStudied":null}
    """.trimIndent()

private val studySkills =
    """
    {"areas":["Study skills"],"chapters":[${chapter(1, "Planning your weeks", done = 1, total = 2)}],"displayWeight":null,"group":null,
     "imageUrl":null,"key":"study-skills","lessonsDone":1,"lessonsKnown":0,"lessonsTotal":2,"mastery":null,"covers":[],"matrix":[],
     "name":"Study skills","nextDate":"2026-11-02","notPlannedReason":null,"preparation":null,"questions":null,"share":null,
     "sharedWith":[],"shortName":"Study skills","source":"plan","topicFrequencySource":null,"topics":[],"topicsKnown":null,"topicsStudied":null}
    """.trimIndent()

/** Optional study the learner added beyond the notice: lessons only, no readiness. */
private val examStrategy =
    """
    {"areas":["Exam strategy"],"chapters":[${chapter(1, "How the exam is built", total = 5)},${chapter(2, "Time on exam day", total = 5)}],
     "displayWeight":null,"extra":true,"group":null,"imageUrl":null,"key":"exam-strategy","lessonsDone":0,"lessonsKnown":0,"lessonsTotal":15,
     "mastery":null,"covers":[],"matrix":[],"name":"Exam strategy","nextDate":"2027-02-22","notPlannedReason":null,"preparation":null,"questions":null,
     "share":null,"sharedWith":[],"shortName":"Exam strategy","source":"plan","topicFrequencySource":null,"topics":[],"topicsKnown":null,
     "topicsStudied":null}
    """.trimIndent()

/**
 * ENEM as a notice exam: two days of subjects, one taken out, a written test and an area outside the notice, with
 * the exam strategy the learner added when [strategy].
 */
fun examSyllabus(strategy: Boolean = false): PathSyllabus =
    ApiJson.decodeFromString(
        """
        {"courseWeights":{"course":"Medicine","edition":null,"institution":"USP","source":{"title":null,"url":"https://www.fuvest.br/pesos"},
          "subjects":[{"name":"Natural sciences and their technologies","weight":3},{"name":"Spanish","weight":1},{"name":"Essay","weight":1}]},
         "examDocument":"notice","fromMaterial":false,"goal":{"id":"$GOAL","kind":"exam","title":"Pass ENEM","displayName":"Pass ENEM"},
         "kind":"notice","knownTopicsReturn":"practice","lessons":{"done":8,"known":4,"total":45},"noticeUrl":null,"passMarks":null,
         "questionsSource":{"edition":"2024 edition","title":null,"url":"https://www.gov.br/inep"},
         "sharedExams":[],"hasNotice":true,
         "subjects":[$spanishSubject,$essaySubject,$natureSubject,$studySkills${if (strategy) ",$examStrategy" else ""}],"topicCount":8,"topicsMapped":true,
         "writtenPractice":{"cadence":"weekly","finalWeeksFrom":"2027-10-01","lessonsBetween":{"biweekly":30,"weekly":15},"parts":["Essay"],"subjects":[$writtenEssay]}}
        """.trimIndent(),
    )

/** A plan of its own modules, without a notice or topics. */
fun modulesSyllabus(): PathSyllabus =
    ApiJson.decodeFromString(
        """
        {"courseWeights":null,"examDocument":"guide","fromMaterial":false,"goal":{"id":"$GOAL","kind":"learn","title":"Learn Python","displayName":"Learn Python"},
         "kind":"modules","knownTopicsReturn":"practice","lessons":{"done":3,"known":2,"total":20},"noticeUrl":null,"passMarks":null,
         "questionsSource":null,"sharedExams":[],
         "subjects":[
          {"areas":["Basics"],"chapters":[${chapter(
            1,
            "Values",
            state = "done",
            done = 3,
            total = 3,
        )},${chapter(2, "Loops", state = "current", done = 0, total = 4)}],
           "displayWeight":null,"group":null,"imageUrl":null,"key":"basics","lessonsDone":3,"lessonsKnown":2,"lessonsTotal":10,"mastery":null,
           "covers":[],"matrix":[],"name":"Python basics","nextDate":"2026-10-29","notPlannedReason":null,"preparation":null,"questions":null,"share":null,
           "sharedWith":[],"shortName":"Basics","source":"plan","topicFrequencySource":null,"topics":[],"topicsKnown":null,"topicsStudied":null},
          {"areas":["Data"],"chapters":[${chapter(3, "Lists")}],
           "displayWeight":null,"group":null,"imageUrl":null,"key":"data","lessonsDone":0,"lessonsKnown":0,"lessonsTotal":10,"mastery":null,
           "covers":[],"matrix":[],"name":"Working with data","nextDate":"2026-11-04","notPlannedReason":null,"preparation":null,"questions":null,"share":null,
           "sharedWith":[],"shortName":"Data","source":"plan","topicFrequencySource":null,"topics":[],"topicsKnown":null,"topicsStudied":null}
         ],"topicCount":0,"topicsMapped":false,"writtenPractice":null}
        """.trimIndent(),
    )

fun modulesWithTopicsLeftOut(): PathSyllabus {
    val syllabus = modulesSyllabus()
    return syllabus.copy(
        subjects =
            syllabus.subjects.map { subject ->
                if (subject.key == "data") {
                    subject.copy(
                        topics =
                            listOf("Reading and writing CSV files", "Cleaning messy data").map { title ->
                                ApiJson.decodeFromString(
                                    """{"chapters":[],"frequency":null,"heading":null,"name":"$title","status":"notPlanned","notPlannedReason":"skipped"}""",
                                )
                            },
                    )
                } else {
                    subject
                }
            },
    )
}

internal fun lesson(
    position: Int,
    title: String,
    state: String,
    minutes: Int = 6,
    plan: String = "planned",
    goalConnection: String? = null,
) = """{"goalConnection":${goalConnection?.let { "\"$it\"" } ?: "null"},"lessonId":"${lessonId(
    position,
)}","minutes":$minutes,"plan":"$plan","skillIds":[],"state":"$state","title":"$title","written":true}"""

/** A narrow goal's chapter: the lesson to open next says what its skill settles in the learner's question. */
fun narrowGoalChapter(): PathGoalChapter =
    ApiJson.decodeFromString(
        """
        {"chapter":{"chapterId":"${chapterId(3)}","level":"beginner","position":3,"state":"current",
          "subject":{"key":"hematology","name":"Hematology"},"title":"Iron studies in heart failure"},
         "counts":{"fading":0,"learning":1,"mastered":0,"new":2,"solid":0,"total":3},
         "goal":{"id":"$GOAL","kind":"learn","title":"Spot iron deficiency in heart failure","displayName":"Iron deficiency in heart failure"},
         "lessons":[${lesson(1, "What ferritin measures", "done", minutes = 4)},
          ${lesson(
            2,
            "Ferritin when inflammation is high",
            "next",
            minutes = 4,
            goalConnection = "Ferritin is how you tell iron deficiency apart in heart failure, where inflammation raises it.",
        )},
          ${lesson(3, "Transferrin saturation", "upcoming", minutes = 4)},
          ${lesson(4, "Reading TSAT with ferritin", "upcoming", minutes = 4)},
          ${lesson(5, "Identify iron deficiency in heart failure", "upcoming", minutes = 4)}],
         "mistakes":{"open":0},
         "nextChapterId":null,
         "skills":[],
         "summaries":[],
         "testOut":{"available":false}}
        """.trimIndent(),
    )

fun goalChapter(): PathGoalChapter =
    ApiJson.decodeFromString(
        """
        {"chapter":{"chapterId":"${chapterId(3)}","level":"beginner","position":3,"state":"current",
          "subject":{"key":"natural-sciences","name":"Natural sciences"},"title":"Waves and sound"},
         "counts":{"fading":1,"learning":1,"mastered":1,"new":1,"solid":0,"total":4},
         "goal":{"id":"$GOAL","kind":"exam","title":"Pass ENEM","displayName":"Pass ENEM"},
         "lessons":[${lesson(1, "What a wave carries", "done")},${lesson(2, "Frequency and pitch", "done", minutes = 8)},
          ${lesson(3, "Echoes and resonance", "next")},${lesson(4, "The Doppler effect", "upcoming")},
          ${lesson(5, "Light as a wave", "upcoming", minutes = 0)}],
         "mistakes":{"open":3},
         "nextChapterId":null,
         "skills":[
          {"description":null,"fading":false,"name":"Describe a wave by its amplitude and wavelength","prerequisiteIds":[],"retrievability":0.9,"skillId":"50000000-0000-4000-8000-000000000001","state":"mastered"},
          {"description":null,"fading":true,"name":"Relate frequency to pitch","prerequisiteIds":[],"retrievability":0.4,"skillId":"50000000-0000-4000-8000-000000000002","state":"learning"},
          {"description":null,"fading":false,"name":"Explain an echo","prerequisiteIds":[],"retrievability":null,"skillId":"50000000-0000-4000-8000-000000000003","state":"new"}],
         "summaries":[{"ideas":["A wave carries **energy**, not matter.","Speed is $\\lambda f$."],"lessonId":"${lessonId(
            1,
        )}","title":"What a wave carries"}],
         "testOut":{"available":true}}
        """.trimIndent(),
    )

private fun practiceBlock(): AreaPractice =
    ApiJson.decodeFromString(
        """
        {"sessionId":"$SESSION","block":{"answered":0,"brainPower":0,"areas": [], "topics": [], "canTestOut":false,"capsules":[],"estimatedBrainPower":10,
          "estimatedMinutes":5,"extra":true,"fullReview":false,"id":"$BLOCK","kind":"practice","lessonId":null,
          "mistakesOnly":false,"netScored":false,"oftenTested":false,"position":3,"questions":8,"refresh":false,"reinforcement":false,
          "opensInPlayer":false,"preparing":false,"screen":"session","status":"active","weakest":false}}
        """.trimIndent(),
    )

internal class FakeGoalContentApi : GoalContentApi {
    var chapters = 0
    var practice: suspend () -> AreaPractice = { practiceBlock() }
    val practiced = mutableListOf<AreaPracticeInput>()

    override suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): PathGoalChapter {
        chapters++
        return goalChapter()
    }

    override suspend fun changeLessons(
        session: AuthenticatedSession,
        key: ChapterKey,
        quote: String,
    ) {
        error("Unexpected plan change")
    }

    override suspend fun practiceArea(
        session: AuthenticatedSession,
        goalId: UUID,
        input: AreaPracticeInput,
    ): AreaPractice {
        practiced += input
        return practice()
    }
}
