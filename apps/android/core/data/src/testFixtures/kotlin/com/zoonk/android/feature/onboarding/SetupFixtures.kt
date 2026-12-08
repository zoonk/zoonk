package com.zoonk.android.feature.onboarding

import com.zoonk.api.ApiJson
import com.zoonk.api.models.Goal
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAttempt
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlacementResult
import com.zoonk.api.models.PlacementResultCourse
import com.zoonk.api.models.PlacementResultCourseChaptersInner
import com.zoonk.api.models.PlacementResultNextLesson
import com.zoonk.api.models.Plan
import com.zoonk.api.models.Syllabus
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
    start: LocalDate,
    end: LocalDate,
    chapters: String = "[]",
) = """
    {"chapterCount":0,"chapters":$chapters,"hours":20,"index":$index,"kind":"$kind","lessonsDone":0,"lessonsTotal":12,
     "mocks":{"count":0,"nextDate":null},"name":"","notPlannedReason":${if (state == "leftOut") "\"time\"" else "null"},"state":"$state","startDate":"$start","endDate":"$end"}
    """.trimIndent()

fun chapterOf(title: String) =
    """
    {"chapterId":null,"deeper":false,"far":false,"lessonsDone":0,"lessonsTotal":4,"skills":[],"state":"upcoming",
     "testedOut":false,"title":"$title","writing":false}
    """.trimIndent()

private fun examPhases(): List<String> {
    val today = LocalDate.now()
    return listOf(
        phaseOf(0, "foundations", "current", today, today.plusDays(20)),
        phaseOf(1, "practice", "upcoming", today.plusDays(21), today.plusDays(40)),
        phaseOf(2, "finalStretch", "upcoming", today.plusDays(41), today.plusDays(52)),
    )
}

fun planOf(
    ready: Boolean = true,
    phases: List<String> = examPhases(),
    targetDate: LocalDate? = LocalDate.now().plusDays(53),
    notice: String? = null,
    feasibility: String? = null,
    numbers: String? = null,
    endDate: LocalDate? = null,
    examChoices: String = "[]",
): Plan {
    val weekStart = LocalDate.now()
    return ApiJson.decodeFromString(
        """
        {"access":{"mocksRequirePlus":false},"areas":[],"changes":[],
         "estimate":{"remainingHours":40,"totalHours":40${endDate?.let { ""","endDate":"$it"""" } ?: ""}},
         "examChoices":$examChoices,"examDocument":"notice","fundedMocks":[],"goalId":"$GOAL_ID","phases":[${phases.joinToString(",")}],
         "planId":"$PLAN_ID","ready":$ready${notice?.let {
            ""","notice":"$it""""
        } ?: ""}${feasibility?.let { ""","feasibility":$it""" } ?: ""}
         ${numbers?.let { ""","numbers":$it""" } ?: ""},
         "schedule":{"dailyMinutes":30,"dailyTimes":[15,30,45],"fullCourse":false,"lightWeeks":[],"studyDays":5,"targetDateEarlierNotice":false,"targetDateEstimated":false,
           "targetDateNamedMonth":false,
           "shape":{"canDiffer":false,"weekdayDays":[1,2,3,4,5],"weekdays":30,"weekend":null,"weekendDays":[]},
           "weekdayMinutes":[0,30,30,30,30,30,0]${targetDate?.let { ""","targetDate":"$it"""" } ?: ""}},
         "steering":{"difficultyBias":"standard","lessonsStudied":0,"practiceBias":"balanced","skippedActivities":[]},
         "languageAim":null,"tools":[],"week":{"days":[],"startDate":"$weekStart","endDate":"${weekStart.plusDays(
            6,
        )}"},
         "weekTime":{"studiedMinutes":0,"targetMinutes":150}}
        """.trimIndent(),
    )
}

fun numbersOf(beforeDeadlineMinutes: Double) =
    """
    {"beforeDeadlineMinutes":$beforeDeadlineMinutes,"scheduledMinutes":${beforeDeadlineMinutes + 60},"context":{"dailyMinutes":30,
     "fromDate":"${LocalDate.now()}","fullCourse":false,"paceFactor":1,"targetDate":"${LocalDate.now().plusDays(53)}",
     "weekdayMinutes":[0,30,30,30,30,30,0]},
     "workload":{"checkpointMinutes":0,"lessonMinutes":0,"practiceMinutes":0,"unwrittenLessonMinutes":0}}
    """.trimIndent()

fun feasibilityOf(
    coreFits: Boolean = true,
    deepensMostAsked: Boolean = true,
) = """
    {"coreFits":$coreFits,"coveredShare":0.8,"deadline":"${LocalDate.now().plusDays(53)}",
     "deepensMostAsked":$deepensMostAsked,"fits":false,"measure":"exam","timeCovers":false}
    """.trimIndent()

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
): Syllabus =
    ApiJson.decodeFromString(
        """
        {"examDocument":"notice","fromMaterial":false,"goal":{"id":"$GOAL_ID","kind":"exam","title":"Pass the bar exam","displayName":"Pass the bar exam"},
         "kind":"$kind","knownTopicsReturn":"practice","lessons":{"done":0,"known":0,"total":40},
         "sharedExams":[],"subjects":[${subjects.joinToString(",")}],"topicCount":0,"topicsMapped":true}
        """.trimIndent(),
    )

fun examGoal(): Goal = goalCreated().goals.single()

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

fun revealTodayOf(): com.zoonk.api.models.PlanRevealToday {
    val today = LocalDate.now().toString()
    val blocks =
        listOf(
            com.zoonk.android.feature.session.fixture(
                "unstarted-study-day-blocks-inner",
                "kind" to "learn",
                "position" to 0,
                "title" to "Mean, median and mode",
                "lessonId" to "019a482c-6a00-7000-8000-000000000011",
                "subject" to "Summarize data with averages and spread",
                "estimatedMinutes" to 6,
                "screen" to "lesson",
            ),
            com.zoonk.android.feature.session.fixture(
                "unstarted-study-day-blocks-inner",
                "kind" to "practice",
                "position" to 1,
                "subject" to "Summarize data with averages and spread",
                "estimatedMinutes" to 4,
            ),
            com.zoonk.android.feature.session.fixture(
                "unstarted-study-day-blocks-inner",
                "kind" to "review",
                "position" to 2,
                "estimatedMinutes" to 5,
            ),
        )
    val todayDay =
        com.zoonk.android.feature.session.decodeFixture<com.zoonk.api.models.StudyDay>(
            "unstarted-study-day",
            "localDate" to today,
            "blocks" to kotlinx.serialization.json.JsonArray(blocks),
            "nextPosition" to 0,
            "state" to "underway",
            "minutes" to
                kotlinx.serialization.json.buildJsonObject {
                    put("dailyGoal", kotlinx.serialization.json.JsonPrimitive(0))
                    put("done", kotlinx.serialization.json.JsonPrimitive(0))
                    put("planned", kotlinx.serialization.json.JsonPrimitive(15))
                    put("left", kotlinx.serialization.json.JsonPrimitive(15))
                },
        )
    return com.zoonk.api.models
        .PlanRevealToday(today = todayDay)
}

/** A Statistics plan in three phases of three chapters each, its first phase current. */
fun learnPlanOf(): Plan =
    planOf(
        targetDate = null,
        endDate = LocalDate.now().plusDays(120),
        phases =
            listOf(
                "Descriptive statistics" to "Summarize data with averages and spread",
                "Probability" to "Reason about chance and outcomes",
                "Inference" to "Draw conclusions from samples",
            ).mapIndexed { index, (name, milestone) ->
                val start = LocalDate.now().plusDays(index * 40L)
                val chapters = listOf("Averages", "Spread", "Charts").joinToString(",", "[", "]") { chapterOf("$name: $it") }
                """
                {"chapterCount":3,"chapters":$chapters,"hours":20,"index":$index,"kind":"learn","lessonsDone":0,"lessonsTotal":12,
                 "mocks":{"count":0,"nextDate":null},"milestone":"$milestone","name":"$name","notPlannedReason":null,
                 "state":"${if (index == 0) "current" else "upcoming"}","startDate":"$start","endDate":"${start.plusDays(39)}"}
                """.trimIndent()
            },
    )

/** The Statistics goal [learnPlanOf] plans. */
fun learnGoalOf(): Goal = examGoal().copy(kind = Goal.Kind.LEARN, title = "Learn statistics", displayName = "Statistics")
