package com.zoonk.android.feature.onboarding

import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAttempt
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlacementResult
import com.zoonk.api.models.PlacementResultCourse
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

fun orderQuestion() =
    """
    {"context":null,"image":null,"itemId":"$ITEM_ID","skillId":"$SKILL_ID","visual":null,"format":"order",
     "options":["Complaint","Answer","Discovery","Trial"],"question":"Put a civil case's stages in order."}
    """.trimIndent()

fun placementOf(
    status: String = "asking",
    next: String? = choiceQuestion(),
    answered: Int = 0,
    complete: Boolean = false,
    focusTest: String? = null,
): Placement =
    ApiJson.decodeFromString(
        """
        {"answered":$answered,"areas":[],"complete":$complete,
         "knownSkillIds":[],"needsItems":[],"next":${next ?: "null"},"started":false,"status":"$status",
         "trueFalseLabels":"trueFalse","focusTest":${focusTest ?: "null"}}
        """.trimIndent(),
    )

fun completionOf(): PlacementCompletion =
    ApiJson.decodeFromString(
        """{"areas":[],"complete":true,"knownSkillIds":[],"lessonsSkipped":0,"testedOutPlanItemIds":[],"focusTest":null}""",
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
) = """
    {"id":"0198a6c4-2f6e-7c1a-9b1e-3f2d4c5b6a77","questions":$questions,"answered":$answered,"minutes":${maxOf(1, questions - answered)},
     "subject":${subject?.let(::subjectRef) ?: "null"},"hint":null}
    """.trimIndent()

/** A course test's open attempt: a search of at most 8 questions for where the learner starts. */
fun placementAttemptOf(answered: Long = 0): PlacementAttempt =
    PlacementAttempt(
        answered = answered,
        chapter = "Civil procedure",
        estimatedMinutes = 4,
        id = java.util.UUID.fromString("0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d"),
        length = PlacementAttempt.Length.QUICK,
        part = PlacementAttempt.Part._1,
        partComplete = false,
        questions = 8,
    )

/** A course test's result: where it starts the learner, the course's bar (4 of 9 lessons started past) and the lesson that's next. */
fun placementResultOf() =
    PlacementResult(
        attemptId = java.util.UUID.fromString("0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d"),
        finishedAt = kotlin.time.Instant.parse("2026-11-27T10:00:00Z"),
        lessonsSkipped = 4,
        course = PlacementResultCourse(done = 0, lessons = 9, skipped = 4),
        stage = 1,
        nextLesson =
            PlacementResultNextLesson(
                id = java.util.UUID.fromString("6f7a8b9c-0d1e-4f2a-8b3c-4d5e6f7a8b9c"),
                title = "News, results and expectations",
                chapter = "Why prices move",
            ),
        changeId = java.util.UUID.fromString("5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b"),
    )

fun focusOfferOf(minutes: Int = 6) = """{"minutes":$minutes,"questions":6}"""

/** Suggested focus rows, the most needed first. */
private fun focusOf() =
    """
    {"state":"suggested","proposal":null,"rows":[
     {"subject":${subjectRef("Administrative law")},"areas":["Administrative law"]},
     {"subject":${subjectRef("Portuguese")},"areas":["Portuguese"]},
     {"subject":{"colorKey":"languages","key":"essay","name":"Essay","shortName":null},"areas":["Essay"]}]}
    """.trimIndent()

fun focusCheckpointOf() = """{"fromEarlierAnswers":false,"lessonsSkipped":14,"focus":${focusOf()}}"""

private fun quickOffer(offer: String) = offer.trim().replaceFirst("{", """{"length":"quick",""")

fun focusTestOf(
    asked: Int = 0,
    sitting: String? = null,
    offer: String? = focusOfferOf(),
    checkpoint: String? = null,
) = """
    {"suggestsFocus":true,"subjects":[${focusSubjects(asked).joinToString(",")}],
     "sitting":${sitting ?: "null"},"offer":${offer ?: "null"},"offers":[${offer?.let(::quickOffer).orEmpty()}],"checkpoint":${checkpoint ?: "null"}}
    """.trimIndent()

private fun stageOf(
    number: Int,
    state: String,
) = """{"chapters":[],"end":null,"lessonsDone":0,"lessonsTotal":12,"number":$number,"state":"$state"}"""

fun planOf(
    ready: Boolean = true,
    notice: String? = null,
): Plan {
    val examDate = LocalDate.now().plusDays(53)

    return ApiJson.decodeFromString(
        """
        {"access":{"mocksRequirePlus":false},"areas":[],"changes":[],"bases":null,
         "examChoices":[],"examDocument":"notice","goalId":"$GOAL_ID","skipped":{"lessons":0,"rows":[]},
         "stages":[${stageOf(1, "current")},${stageOf(2, "upcoming")},${stageOf(3, "upcoming")}],
         "planId":"$PLAN_ID","ready":$ready${notice?.let { ""","notice":"$it"""" }.orEmpty()},
         "keepsStudying":false,"next":null,"pendingRedos":[],
         "examDate":{"date":"$examDate","earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":false},
         "state":null,"numbers":{"known":0,"studied":0,"total":36},
         "steering":{"difficultyBias":"standard","lessonsStudied":0,"practice":{"amount":"usual","until":null},
                 "review":{"off":false,"until":null},"mocks":null,"skippedActivities":[]},
         "languageAim":null}
        """.trimIndent(),
    )
}

fun examGoal(): PathGoal = goalCreated().goals.single()

private fun readingQuestion() =
    """
    {"kind":"question","question":{"audio":null,"audioPending":false,"id":"reading-1","level":"A2","options":["Every Saturday","Every Sunday","Never"],
     "passage":"Marco va al mercato ogni sabato.","question":"When does Marco go to the market?","skill":"reading"}}
    """.trimIndent()

fun listeningQuestion(
    audioUrl: String? = null,
    audioPending: Boolean = false,
): String {
    val audio =
        audioUrl?.let {
            """{"checking":false,"durationMs":null,"id":"00000000-0000-4000-8000-0000000000c1","language":"it","url":"$it"}"""
        }
            ?: "null"
    return """
        {"kind":"question","question":{"audio":$audio,"audioPending":$audioPending,"id":"listening-1","level":"A2","options":["At the station","At home"],
         "passage":"Ci vediamo alla stazione alle otto.","question":"Where are they meeting?","skill":"listening"}}
        """.trimIndent()
}

const val DONE_NEXT = """{"kind":"done"}"""

/** [attemptId] is an open test's: a start answers with it, and a read of a test left open. [canStop]: stopping would save a level. */
fun levelTestOf(
    next: String = readingQuestion(),
    answered: Int = 0,
    total: Int = 12,
    attemptId: String? = null,
    canStop: Boolean = false,
): LanguageLevelTest =
    ApiJson.decodeFromString(
        """
        {"answered":$answered,"canStop":$canStop,"lastCorrect":null,"levels":[],"next":$next,"status":"ready",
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
