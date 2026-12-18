package com.zoonk.android.feature.mock.runner

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.mock.runner.HandedIn
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockPlanOfferInput
import com.zoonk.api.models.MockPlanOfferResult
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File
import kotlin.time.Clock
import kotlin.time.Duration.Companion.hours

internal const val RUN_BLOCK = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01"
internal const val ITEM_ONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b11"
internal const val ITEM_TWO = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b12"
internal const val ITEM_THREE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b13"
private const val SKILL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b21"

internal fun question(
    item: String,
    number: Int,
    text: String,
    options: List<String> = listOf("2", "3", "4"),
    format: String = "multipleChoice",
    wrongPenalty: Double? = null,
) = """{"area":"Mathematics","context":null,"entry":null,${wrongPenalty?.let {
    """"wrongPenalty":$it,"""
}.orEmpty()}"format":"$format","image":null,"itemId":"$item","number":$number,
    "options":[${options.joinToString(
    ",",
) { "\"$it\"" }}],"question":"$text","select":null,"set":null,"skillId":"$SKILL","unit":null,"visual":null}"""

/** A running mock of two sections; [current] and [extra]'s top-level fields replace the defaults. */
internal fun runningMock(
    current: String = currentSection(),
    extra: String = "",
): MockExam {
    val base =
        ApiJson
            .parseToJsonElement(
                """
                {"adapt":null,"blockId":"$RUN_BLOCK","brainPower":0,"breakUntil":null,"canMove":false,"ceremony":null,"certificates":[],"checklist":[],
                 "current":$current,
                 "date":"2026-10-29","day":null,"essays":[],"examDocument":"notice","examName":"ENEM","examQuestions":null,
                 "fullLength":true,"goalId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01","leftOut":[],"minutes":60,"missionMoment":null,"mistakes":[],"mockId":null,"practiceAvailable":false,
                 "number":3,"passMarks":null,"planItemId":null,"purpose":"practice","questions":3,"reached":{"energy":null,"level":null},
                 "result":null,"reusedQuestions":0,"review":[],"scoreNotes":{"counts":"rightAnswers","noticeScoring":null,"relative":false,"scale":null},
                 "scoring":"raw","scoringNote":null,"settling":false,
                 "sections":[{"breakAfterMinutes":null,"colorKey":"math","essays":0,"index":0,"minutes":30,"name":"Mathematics","navigation":null,"questions":2,"status":"current","tools":null},
                  {"breakAfterMinutes":null,"colorKey":"languages","essays":0,"index":1,"minutes":30,"name":"Languages","navigation":null,"questions":1,"status":"upcoming","tools":null}],
                 "sessionId":null,"shape":{"area":null,"day":1,"kind":"full"},
                 "sizeSource":{"formats":null,"material":false,"pastEdition":null,"questions":"notice","subjects":null,"time":"notice"},
                 "speaking":null,"startTime":null,"status":"running","timeZone":"UTC","trueFalseLabels":"trueFalse"}
                """.trimIndent(),
            ).jsonObject
    val fields = if (extra.isEmpty()) emptyMap() else ApiJson.parseToJsonElement("{$extra}").jsonObject
    return ApiJson.decodeFromJsonElement<MockExam>(JsonObject(base + fields))
}

internal fun currentSection(
    section: Int = 0,
    questions: String = "${question(ITEM_ONE, 1, "What is 1 + 1?")},${question(ITEM_TWO, 2, "What is 1 + 2?")}",
    drafts: String = "",
    deadline: String = "${Clock.System.now() + 1.hours}",
    kind: String = "null",
    questionTotal: Int = if (questions.isEmpty()) 0 else 2,
    resume: Int = 0,
    changesLeft: Int? = null,
    changedItemIds: List<String> = emptyList(),
    pace: String = "null",
): String {
    val changed = changedItemIds.joinToString(",") { "\"$it\"" }
    return """{"changedItemIds":[$changed],"changesLeft":$changesLeft,"deadline":"$deadline","drafts":[$drafts],"kind":$kind,"pace":$pace,"plays":[],
        "questionTotal":$questionTotal,"questions":[$questions],"resume":$resume,"section":$section}"""
}

/** A running mock whose first section moves by [navigation], main's section rules. */
internal fun navigatedMock(
    navigation: String,
    current: String = currentSection(),
) = runningMock(
    current = current,
    extra =
        """"sections":[{"breakAfterMinutes":null,"colorKey":"math","essays":0,"index":0,"minutes":30,"name":"Mathematics","navigation":$navigation,"questions":2,"status":"current","tools":null},
            {"breakAfterMinutes":null,"colorKey":"languages","essays":0,"index":1,"minutes":30,"name":"Languages","navigation":null,"questions":1,"status":"upcoming","tools":null}]""",
)

internal const val FORWARD_ONLY = """{"answerChanges":null,"forwardOnly":true,"itemSeconds":null,"mustAnswer":false}"""
internal const val A_MINUTE_EACH = """{"answerChanges":null,"forwardOnly":true,"itemSeconds":60,"mustAnswer":false}"""

/** The second section, as the mock reads once the first is handed in. */
internal fun secondSection() =
    runningMock(
        current =
            currentSection(
                section = 1,
                questions = question(ITEM_THREE, 1, "Which word is a noun?", listOf("run", "house")),
                questionTotal = 1,
            ),
        extra =
            """"sections":[{"breakAfterMinutes":null,"colorKey":"math","essays":0,"index":0,"minutes":30,"name":"Mathematics","navigation":null,"questions":2,"status":"done","tools":null},
            {"breakAfterMinutes":null,"colorKey":"languages","essays":0,"index":1,"minutes":30,"name":"Languages","navigation":null,"questions":1,"status":"current","tools":null}]""",
    )

internal class FakeMockRunApi(
    var mock: MockExam = runningMock(),
) : MockRunApi {
    val saved = mutableListOf<MockDraft>()
    var afterFinish: MockExam? = null
    var saveFailure: ApiException? = null
    var saveOutcome = SaveOutcome.Stored

    /** Holds every save until completed, as a slow connection does. */
    var saveGate: CompletableDeferred<Unit>? = null

    /** Holds a hand-in until completed, then fails it with [stepFailure] if set. */
    var stepGate: CompletableDeferred<Unit>? = null
    var stepFailure: ApiException? = null
    var plays = 0

    /** The mock as read once its essays are graded; [gradeGate] holds grading until completed. */
    var afterGrade: MockExam? = null
    var gradeFailure: ApiException? = null
    var gradeGate: CompletableDeferred<Unit>? = null
    var grades = 0
    val offers = mutableListOf<MockPlanOfferInput.Offer>()
    var offerFailure: ApiException? = null
    var afterOffer: (() -> Unit)? = null

    /** GETs of the mock, and finishes sent, as the server counts them. */
    var reads = 0
    var finishes = 0

    override suspend fun mock(
        session: AuthenticatedSession,
        blockId: String,
    ): MockExam {
        reads++
        return mock
    }

    override suspend fun save(
        session: AuthenticatedSession,
        blockId: String,
        draft: MockDraft,
    ): SaveOutcome {
        saveGate?.await()
        saveFailure?.let { throw it }
        if (saveOutcome == SaveOutcome.Refused) return saveOutcome
        saved += draft
        return SaveOutcome.Stored
    }

    override suspend fun submitSection(
        session: AuthenticatedSession,
        blockId: String,
        section: Int,
        timeZone: String,
    ): HandedIn {
        stepGate?.await()
        stepFailure?.let { throw it }
        return HandedIn(mock, null)
    }

    override suspend fun endBreak(
        session: AuthenticatedSession,
        blockId: String,
    ) = Unit

    override suspend fun play(
        session: AuthenticatedSession,
        blockId: String,
        setId: String,
    ): PlayOutcome = PlayOutcome.Counted(++plays)

    /** Runs the next speaking starts answer with, one each, before the paper is written. */
    val paperWritings = ArrayDeque<String>()
    var speakingGate: CompletableDeferred<Unit>? = null
    var speakingStarts = 0
    var speakingFailure: ApiException? = null

    override suspend fun startSpeaking(
        session: AuthenticatedSession,
        blockId: String,
    ): String? {
        speakingStarts++
        speakingGate?.await()
        paperWritings.removeFirstOrNull()?.let { return it }
        speakingFailure?.let { throw it }
        return null
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    ): HandedIn {
        finishes++
        afterFinish?.let { mock = it }
        return HandedIn(mock, null)
    }

    override suspend fun gradeEssays(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    ) {
        grades++
        gradeGate?.await()
        gradeFailure?.let { throw it }
        afterGrade?.let { mock = it }
    }

    override suspend fun adapt(
        session: AuthenticatedSession,
        blockId: String,
        offer: MockPlanOfferInput.Offer,
        timeZone: String,
    ): MockPlanOfferResult {
        offerFailure?.let { throw it }
        offers += offer
        afterOffer?.invoke()
        return MockPlanOfferResult(changeId = null, lessonsSkipped = 3, status = MockPlanOfferResult.Status.APPLIED)
    }

    /** The file an export answers with, none a failure to prepare it; [exportGate] holds it until completed. */
    var exported: File? = null
    var exportGate: CompletableDeferred<Unit>? = null

    override suspend fun export(
        session: AuthenticatedSession,
        blockId: String,
    ): File {
        exportGate?.await()
        return exported ?: throw ApiException(ApiError.Unavailable)
    }
}

internal val UNREACHABLE = ApiException(ApiError.Network)
