package com.zoonk.android.feature.onboarding

import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAttempt
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlacementResult
import com.zoonk.api.models.PlacementResultCourse
import com.zoonk.api.models.PlacementResultCourseChaptersInner
import com.zoonk.api.models.PlacementResultNextLesson
import com.zoonk.api.models.Plan
import java.time.LocalDate

const val ITEM_ID = "2b3c4d5e-6f70-4a81-9b2c-3d4e5f607182"
const val NEXT_ITEM_ID = "3c4d5e6f-7081-4b92-8c3d-4e5f60718293"
private const val SKILL_ID = "5e6f7081-92a3-4db4-8e5f-607182930415"
private const val PLAN_ID = "6f708192-a3b4-4ec5-9f60-718293041526"

private fun choiceQuestion() =
    """
    {"context":null,"image":null,"itemId":"$ITEM_ID","skillId":"$SKILL_ID","visual":null,"format":"multipleChoice",
     "options":["The Supreme Court","A district court","A county court"],"question":"Which court hears appeals from state courts?","select":1}
    """.trimIndent()

fun trueFalseQuestion(itemId: String = ITEM_ID) =
    """
    {"context":null,"image":null,"itemId":"$itemId","skillId":"$SKILL_ID","visual":null,"format":"trueFalse",
     "options":null,"question":"A contract needs consideration to be binding."}
    """.trimIndent()

fun orderQuestion(
    question: String = "Put a civil case's stages in order.",
    options: List<String> = listOf("Complaint", "Answer", "Discovery", "Trial"),
) = """
    {"context":null,"image":null,"itemId":"$ITEM_ID","skillId":"$SKILL_ID","visual":null,"format":"order",
     "options":[${options.joinToString(",") { "\"$it\"" }}],"question":"$question"}
    """.trimIndent()

fun placementOf(
    status: String = "asking",
    next: String? = choiceQuestion(),
    answered: Int = 0,
    started: Boolean = false,
    complete: Boolean = false,
    spent: Double = 0.0,
    dayBudgetUsed: Boolean = false,
    focusTest: String? = null,
): Placement =
    ApiJson.decodeFromString(
        """
        {"answered":$answered,"areas":[],"complete":$complete,"dayBudgetSpent":$spent,"dayBudgetUsed":$dayBudgetUsed,
         "knownSkillIds":[],"needsItems":[],"next":${next ?: "null"},"phases":[],"started":$started,"status":"$status",
         "trueFalseLabels":"trueFalse","focusTest":${focusTest ?: "null"}}
        """.trimIndent(),
    )

fun completionOf(focusTest: String? = null): PlacementCompletion =
    ApiJson.decodeFromString(
        """{"areas":[],"complete":true,"knownSkillIds":[],"lessonsSkipped":0,"phases":[],"testedOutPlanItemIds":[],"focusTest":${focusTest ?: "null"}}""",
    )

/** The subjects of a fictional public-service exam, in its notice's order, before its written Essay. */
val EXAM_SUBJECTS =
    listOf(
        "Portuguese",
        "Mathematics",
        "Logical reasoning",
        "Information technology",
        "Constitutional law",
        "Administrative law",
        "Public administration",
        "Public ethics",
        "Accounting",
        "Public finance",
        "Economics",
        "Statistics",
        "Data analysis",
        "Records management",
        "Procurement",
        "Project management",
        "Citizen service",
        "Data protection",
    )

private fun focusColorKey(name: String) =
    when (name) {
        "Administrative law" -> "business"
        "Portuguese", "Essay" -> "languages"
        "Statistics" -> "math"
        else -> "general"
    }

private fun subjectRef(name: String) =
    """{"colorKey":"${focusColorKey(name)}","key":"${name.lowercase().replace(' ', '-')}","name":"$name","shortName":null}"""

/**
 * The first [asked] subjects have two responses each, in turn both "I don't know yet", one unknown and one wrong, or one of
 * two right; the Essay is a written part the test can't check.
 */
private fun focusSubjects(asked: Int) =
    EXAM_SUBJECTS.mapIndexed { index, name ->
        val answered = index < asked
        val dontKnow = if (answered) 2 - index % 3 else 0
        val right = if (answered && index % 3 == 2) 1 else 0
        """{"colorKey":"${focusColorKey(name)}","key":"${name.lowercase().replace(
            ' ',
            '-',
        )}","name":"$name","shortName":null,"state":"${if (answered) "answered" else "notAsked"}",
           "part":null,"asked":${if (answered) 2 else 0},"dontKnow":$dontKnow,"right":$right}"""
    } +
        """{"colorKey":"languages","key":"essay","name":"Essay","shortName":null,"state":"notChecked","part":"written","asked":0,"dontKnow":0,"right":0}"""

fun focusSittingOf(
    answered: Int = 0,
    questions: Int = 15,
    subject: String? = "Administrative law",
    hint: String? = null,
) = """
    {"id":"sitting-1","questions":$questions,"answered":$answered,"minutes":${maxOf(1, questions - answered)},
     "subject":${subject?.let(::subjectRef) ?: "null"},"hint":${hint?.let { "\"$it\"" } ?: "null"}}
    """.trimIndent()

/** A course test's open attempt: a search of at most [questions] for where the learner starts. */
fun placementAttemptOf(
    answered: Long = 0,
    questions: Long = 8,
    chapter: String? = "Civil procedure",
): PlacementAttempt =
    PlacementAttempt(
        answered = answered,
        chapter = chapter,
        estimatedMinutes = 4,
        id = java.util.UUID.fromString("0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d"),
        length = PlacementAttempt.Length.QUICK,
        part = PlacementAttempt.Part._1,
        partComplete = false,
        questions = questions,
    )

/**
 * A course test's result: where it starts the learner, the course's line in plan order (4 of 9 lessons started past,
 * the start in the third chapter) and the lesson that's next. [course] null is a result from before the plan existed.
 */
fun placementResultOf(
    lessonsSkipped: Long = 4,
    chapter: String? = "Why prices move",
    course: PlacementResultCourse? =
        PlacementResultCourse(
            lessons = 9,
            chapters =
                listOf(
                    PlacementResultCourseChaptersInner(done = 0, lessons = 2, skipped = 2, start = false),
                    PlacementResultCourseChaptersInner(done = 0, lessons = 2, skipped = 2, start = false),
                    PlacementResultCourseChaptersInner(done = 0, lessons = 2, skipped = 0, start = true),
                    PlacementResultCourseChaptersInner(done = 0, lessons = 3, skipped = 0, start = false),
                ),
        ),
    changeId: java.util.UUID? = java.util.UUID.fromString("5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b"),
) = PlacementResult(
    attemptId = java.util.UUID.fromString("0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d"),
    finishedAt = kotlin.time.Instant.parse("2026-11-27T10:00:00Z"),
    lessonsSkipped = lessonsSkipped,
    chapter = chapter,
    course = course,
    nextLesson =
        PlacementResultNextLesson(
            id = java.util.UUID.fromString("6f7a8b9c-0d1e-4f2a-8b3c-4d5e6f7a8b9c"),
            title = "News, results and expectations",
            estimatedMinutes = 5,
            chapter = "Reading company news",
        ),
    changeId = changeId,
)

fun focusOfferOf(
    minutes: Int = 6,
    questions: Int = 6,
) = """{"minutes":$minutes,"questions":$questions}"""

/** Suggested focus rows, the most needed first. */
fun focusOf(
    state: String = "ifTimeShort",
    proposal: String? = null,
) = """
    {"state":"$state","proposal":${proposal ?: "null"},"rows":[
     {"subject":${subjectRef("Administrative law")},"areas":["Administrative law"]},
     {"subject":${subjectRef("Portuguese")},"areas":["Portuguese"]},
     {"subject":{"colorKey":"languages","key":"essay","name":"Essay","shortName":null},"areas":["Essay"]}]}
    """.trimIndent()

fun focusCheckpointOf(
    lessonsSkipped: Int = 14,
    focus: String? = focusOf(),
) = """{"lessonsSkipped":$lessonsSkipped,"focus":${focus ?: "null"}}"""

fun focusTestOf(
    asked: Int = 0,
    sitting: String? = null,
    offer: String? = focusOfferOf(),
    checkpoint: String? = null,
    sessionQuestions: String = "off",
    suggestsFocus: Boolean = true,
) = """
    {"suggestsFocus":$suggestsFocus,"subjects":[${focusSubjects(asked).joinToString(",")}],
     "sitting":${sitting ?: "null"},"offer":${offer ?: "null"},"checkpoint":${checkpoint ?: "null"},"sessionQuestions":"$sessionQuestions"}
    """.trimIndent()

fun phaseOf(
    index: Int,
    kind: String,
    state: String,
    chapters: String = "[]",
    name: String? = null,
    milestone: String? = null,
) = """
    {"chapters":$chapters,"checkpoint":null,"index":$index,"kind":"$kind","lessonShare":0.333333,
     "lessonsDone":0,"lessonsTotal":12,"name":${ApiJson.encodeToString(name)},
     "milestone":${ApiJson.encodeToString(milestone)},"state":"$state"}
    """.trimIndent()

fun chapterOf(title: String) =
    """
    {"cells":null,"chapterId":null,"deeper":false,"far":false,"lessonsDone":0,"lessonsTotal":4,"skillId":null,
     "skills":[],"state":"upcoming","testedOut":false,"title":"$title","unitCall":null,"writing":false}
    """.trimIndent()

private fun examPhases(): List<String> =
    listOf(
        phaseOf(0, "foundations", "current"),
        phaseOf(1, "gaps", "upcoming"),
        phaseOf(2, "practice", "upcoming"),
    )

fun planOf(
    ready: Boolean = true,
    phases: List<String> = examPhases(),
    targetDate: LocalDate? = LocalDate.now().plusDays(53),
    notice: String? = null,
    examChoices: String = "[]",
): Plan {
    val examDate =
        targetDate?.let {
            """{"date":"$it","earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":false}"""
        }
    return ApiJson.decodeFromString(
        """
        {"access":{"mocksRequirePlus":false},"areas":[],"changes":[],"bases":null,
         "examChoices":$examChoices,"examDocument":"notice","goalId":"$GOAL_ID","phases":[${phases.joinToString(",")}],
         "planId":"$PLAN_ID","ready":$ready${notice?.let { ""","notice":"$it"""" }.orEmpty()},
         "currentPhase":${0.takeIf { ready }},"challengesLeft":0,"keepsStudying":false,"next":null,"pendingRedos":[],"examDate":$examDate,
         "state":null,"numbers":{"known":0,"studied":0,"total":${12 * phases.size}},
         "steering":{"difficultyBias":"standard","lessonsStudied":0,"practiceBias":"balanced","skippedActivities":[]},
         "languageAim":null,"tools":[]}
        """.trimIndent(),
    )
}

fun subjectOf(
    name: String,
    percent: Int? = null,
    assumed: Boolean = false,
) = """
    {"areas":["$name"],"chapters":[],"covers":[],"key":"${name.lowercase().replace(' ', '-')}","lessonsDone":0,"lessonsKnown":0,
     "lessonsTotal":10,"matrix":[],"name":"$name","sharedWith":[],"shortName":"$name","source":"notice","topics":[]
     ${percent?.let {
    ""","displayWeight":{"basis":"${if (assumed) "assumed" else "stated"}","percent":$it,"share":${it / 100.0}}"""
} ?: ""}}
    """.trimIndent()

fun syllabusOf(
    subjects: List<String>,
    kind: String = "notice",
): PathSyllabus =
    ApiJson.decodeFromString(
        """
        {"examDocument":"notice","fromMaterial":false,"goal":{"id":"$GOAL_ID","kind":"exam","title":"Pass the bar exam","displayName":"Pass the bar exam"},
         "kind":"$kind","knownTopicsReturn":"practice","lessons":{"done":0,"known":0,"total":40},
         "sharedExams":[],"subjects":[${subjects.joinToString(",")}],"topicCount":0,"topicsMapped":true}
        """.trimIndent(),
    )

fun examGoal(): PathGoal = goalCreated().goals.single()

private fun readingQuestion() =
    """
    {"kind":"question","question":{"audio":null,"audioPending":false,"id":"reading-1","level":"A2","options":["Every Saturday","Every Sunday","Never"],
     "passage":"Marco va al mercato ogni sabato.","question":"When does Marco go to the market?","skill":"reading"}}
    """.trimIndent()

fun listeningQuestion(
    audioUrl: String? = null,
    audioPending: Boolean = false,
    durationMs: Long? = null,
): String {
    val audio =
        audioUrl?.let {
            """{"checking":false,"durationMs":$durationMs,"id":"00000000-0000-4000-8000-0000000000c1","language":"it","url":"$it"}"""
        }
            ?: "null"
    return """
        {"kind":"question","question":{"audio":$audio,"audioPending":$audioPending,"id":"listening-1","level":"A2","options":["At the station","At home"],
         "passage":"Ci vediamo alla stazione alle otto.","question":"Where are they meeting?","skill":"listening"}}
        """.trimIndent()
}

const val SPEAKING_NEXT =
    """{"kind":"speaking","speaking":{"level":"A2","sentence":"Vorrei un caffè, per favore.","translation":"I'd like a coffee, please."}}"""

const val DONE_NEXT = """{"kind":"done"}"""

fun skillLevelOf(
    skill: String,
    label: String,
    score: Double,
) = """{"label":"$label","score":$score,"skill":"$skill"}"""

/** [attemptId] is an open test's: a start answers with it, and a read of a test left open. [canStop]: stopping would save a level. */
fun levelTestOf(
    next: String = readingQuestion(),
    answered: Int = 0,
    total: Int = 12,
    levels: List<String> = emptyList(),
    attemptId: String? = null,
    canStop: Boolean = false,
): LanguageLevelTest =
    ApiJson.decodeFromString(
        """
        {"answered":$answered,"canStop":$canStop,"lastCorrect":null,"levels":[${levels.joinToString(",")}],"next":$next,"status":"ready",
         "showAlphabetNote":false,"targetLanguage":"it","total":$total,"estimatedMinutes":6${attemptJson(attemptId)}}
        """.trimIndent(),
    )

fun preparingTestOf(
    startedAt: String? = null,
    attemptId: String? = null,
): LanguageLevelTest =
    ApiJson.decodeFromString(
        """{"expectedSeconds":120,"showAlphabetNote":false,"startedAt":${startedAt?.let {
            "\"$it\""
        } ?: "null"},"status":"preparing","total":12,"estimatedMinutes":6${attemptJson(attemptId)}}""",
    )

private fun attemptJson(attemptId: String?) = attemptId?.let { ""","attemptId":"$it"""" }.orEmpty()

/** CGU 2026's specialty choice, with [subject] the option the plan follows or null until the learner picks. */
fun specialtyChoice(subject: String? = null) =
    """
    [{"group":"Especialidade","leftOut":{"examPoints":360,"examQuestions":null,"name":"Conhecimentos específicos (P3)","points":180,"questions":null},
      "options":[{"name":"Auditoria","shortName":null},{"name":"Tecnologia da Informação – Desenvolvimento de Sistemas","shortName":"Desenvolvimento de Sistemas"}],
      "subjects":[${subject?.let { "\"$it\"" }.orEmpty()}],"take":1,"required":false}]
    """.trimIndent()

/** A Statistics plan in three phases of three chapters each, its first phase current. */
fun learnPlanOf(): Plan =
    planOf(
        targetDate = null,
        phases =
            listOf(
                "Descriptive statistics" to "Summarize data with averages and spread",
                "Probability" to "Reason about chance and outcomes",
                "Inference" to "Draw conclusions from samples",
            ).mapIndexed { index, (name, milestone) ->
                val chapters = listOf("Averages", "Spread", "Charts").joinToString(",", "[", "]") { chapterOf("$name: $it") }
                phaseOf(index, "learn", if (index == 0) "current" else "upcoming", chapters, name, milestone)
            },
    )

/** The Statistics goal [learnPlanOf] plans. */
fun learnGoalOf(): PathGoal = examGoal().copy(kind = PathGoal.Kind.LEARN, title = "Learn statistics", displayName = "Statistics")
