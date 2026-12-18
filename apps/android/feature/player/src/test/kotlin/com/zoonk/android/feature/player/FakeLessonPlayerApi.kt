package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.android.feature.goalcontent.GoalContentApi
import com.zoonk.android.feature.goalcontent.goalChapter
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.AreaPractice
import com.zoonk.api.models.AreaPracticeInput
import com.zoonk.api.models.KeepSituationRunInput
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonClockResult
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonOrderInput
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.PathChapterLesson
import com.zoonk.api.models.PathGoalChapter
import com.zoonk.api.models.SaveSituationRuleInput
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID

const val LESSON_ID = "00000000-0000-4000-8000-0000000000aa"
const val RUN_ID = "00000000-0000-4000-8000-0000000000bb"
private const val NEXT_LESSON_ID = "00000000-0000-4000-8000-0000000000cc"
const val CHAPTER_ID = "00000000-0000-4000-8000-0000000000dd"
private const val DONE_LESSON_ID = "00000000-0000-4000-8000-0000000000ff"

fun playable(
    steps: List<LessonStep>,
    map: LessonMap? = null,
) = PlayableLesson(
    id = LESSON_ID,
    title = "Why clouds float",
    description = "What keeps a cloud up.",
    language = "en",
    targetLanguage = null,
    chapterId = CHAPTER_ID,
    steps = steps,
    map = map,
    tutorSuggestions = emptyList(),
)

fun checkResult(
    isCorrect: Boolean,
    feedback: String? = null,
    keyPoints: String = "null",
    checked: Boolean = true,
    expected: ActivityExpected? = null,
    correctAnswer: String? = null,
): LessonStepCheckResult =
    ApiJson.decodeFromString(
        """
        {"checked":$checked,"correctAnswer":${JsonPrimitive(correctAnswer)},"corrections":[],"expected":${expected?.let {
            ApiJson.encodeToString(
                ActivityExpected.serializer(),
                it,
            )
        }},"feedback":${JsonPrimitive(feedback)},
         "isCorrect":$isCorrect,"keyPoints":$keyPoints,"savedMistake":false,"score":null,"spelling":null}
        """.trimIndent(),
    )

/** An answer from a sitting before the fake run's `startedAt`. */
const val EARLIER_SITTING = "2026-10-28T09:59:00Z"

/** A saved answer as a run sends it back; [answer] is its JSON, null for a recording. */
fun runAnswerJson(
    stepId: String,
    isCorrect: Boolean,
    answer: String = "null",
    answerText: String? = null,
    answeredAt: String = "2026-10-28T10:01:00Z",
    /** A spoken take the learner said they said right: answered, checked neither way. */
    disputed: Boolean = false,
): String =
    """
    {"answer":$answer,"answeredAt":"$answeredAt","isCorrect":$isCorrect,"stepId":"$stepId",
     "result":{"answerText":${answerText?.let { "\"$it\"" } ?: "null"},"checked":${!disputed},"correctAnswer":null,"corrections":[],
     "expected":null,"feedback":null,"isCorrect":$isCorrect,"keyPoints":null,"savedMistake":false,
     "score":null,"spelling":null${if (disputed) ",\"disputed\":true" else ""}}}
    """.trimIndent()

val COMPLETION =
    """
    {"ceremony":null,"certificates":[],"reached":{"energy":null,"level":null},"brainPower":30,"correctCount":2,"energyDelta":0.5,
     "incorrectCount":0,"isFirstCompletion":true,"seconds":120,"studyBlock":null,
     "totalBrainPower":130}
    """.trimIndent()

/** Records what the player sent; [runAnswers] are the answers an open run resumes with. */
class FakeLessonPlayerApi(
    var load: LessonLoad,
) : LessonPlayerApi {
    override suspend fun changeOrder(
        session: AuthenticatedSession,
        goal: java.util.UUID,
        input: LessonOrderInput,
    ) = Unit

    override suspend fun saveRule(
        session: AuthenticatedSession,
        goal: java.util.UUID,
        input: SaveSituationRuleInput,
    ): Nothing = error("Unexpected rule")

    override suspend fun saveRun(
        session: AuthenticatedSession,
        goal: java.util.UUID,
        input: KeepSituationRunInput,
        carry: Boolean,
    ) = null

    val checks = mutableListOf<Pair<String, LessonStepCheckInput>>()
    val completions = mutableListOf<String>()

    /** Each completion's screens the app couldn't show. */
    val unplayableSent = mutableListOf<List<String>>()
    var optionalStepIds = "[]"
    var runAnswers = "[]"
    var runSessionId: UUID? = null
    var runPlace: LessonPlace? = null
    val places = mutableListOf<LessonPlaceInput>()
    var placeResponse: suspend (LessonPlaceInput) -> Unit = {}
    val skippedWriting = mutableListOf<List<String>>()
    var clockId: UUID? = null
    val clockUpdates = mutableListOf<Pair<AuthenticatedSession, LessonClockInput>>()
    var clockResponse: suspend (LessonClockInput) -> LessonClockResult = { LessonClockResult(LessonClockResult.Status.UPDATED) }

    /** The lesson opening an older server sent with the run, which the player ignores. */
    var support = "null"
    var startFailures = 0
    var checkFailures = 0
    var completeFailures = 0
    var completeGate: CompletableDeferred<Unit>? = null
    var completion = COMPLETION
    var grade: (String, LessonStepCheckInput) -> LessonStepCheckResult = { _, _ -> checkResult(isCorrect = true) }
    var gate: CompletableDeferred<Unit>? = null
    var lessonGate: CompletableDeferred<Unit>? = null
    val readinessStates = ArrayDeque<String>()
    var readinessKind = "lesson"
    var readinessSetAside = false
    var readinessGenerationId = "gen-1"
    var warmUpId: String? = null
    var writes = 0
    var writeResponse: suspend () -> LessonGeneration = { ApiJson.decodeFromString("""{"generationId":"gen-1","status":"generating"}""") }

    override suspend fun lesson(
        session: AuthenticatedSession?,
        lessonId: String,
    ): LessonLoad {
        lessonGate?.await()
        return load
    }

    override suspend fun challengeTeam(
        session: AuthenticatedSession,
        lessonId: String,
    ) = emptyList<String>()

    val startRunIds = mutableListOf<String?>()
    var startGate: kotlinx.coroutines.CompletableDeferred<Unit>? = null

    override suspend fun start(
        session: AuthenticatedSession,
        lessonId: String,
        studySessionId: String?,
        runId: String?,
    ): LessonStart {
        startRunIds += runId
        startGate?.await()
        if (startFailures > 0) {
            startFailures--
            throw ApiException(ApiError.Network)
        }
        return LessonStart.Started(
            ApiJson.decodeFromString(
                """
                {"place":${runPlace?.let { ApiJson.encodeToString(LessonPlace.serializer(), it) }},"clockId":${clockId?.let {
                    "\"$it\""
                } ?: "null"},"sessionId":${runSessionId?.let {
                    "\"$it\""
                }},"answers":$runAnswers,"hyperdrive":{"knownStepIds":[],"streak":0},"optionalStepIds":$optionalStepIds,"runId":"$RUN_ID",
                 "replay":false,"saved":false,"startedAt":"2026-10-28T10:00:00Z","support":$support}
                """.trimIndent(),
            ),
        )
    }

    override suspend fun check(
        session: AuthenticatedSession,
        stepId: String,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult {
        checks += stepId to input
        gate?.await()
        if (checkFailures > 0) {
            checkFailures--
            throw ApiException(ApiError.Network)
        }
        return grade(stepId, input)
    }

    override suspend fun place(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
    ) {
        places += input
        placeResponse(input)
    }

    override suspend fun clock(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonClockInput,
    ): LessonClockResult {
        check(lessonId == LESSON_ID)
        clockUpdates += session to input
        return clockResponse(input)
    }

    override suspend fun explainAnswer(
        session: AuthenticatedSession,
        stepId: String,
        answer: String,
    ) = "It names the droplets, not why they float."

    var spokenGrade: suspend () -> SpokenAnswerGrade = { throw ApiException(ApiError.Unavailable) }

    override suspend fun speak(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        studySessionId: String?,
    ) = spokenGrade()

    override suspend fun complete(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
        skippedWritingStepIds: List<String>,
        unplayableStepIds: List<String>,
        orderOverride: kotlinx.serialization.json.JsonElement?,
    ): LibraryLessonCompletion {
        completeGate?.await()
        if (completeFailures > 0) {
            completeFailures--
            throw ApiException(ApiError.Network)
        }
        skippedWriting += skippedWritingStepIds
        completions += runId
        unplayableSent += unplayableStepIds
        return ApiJson.decodeFromString(completion)
    }

    val dismissedOffers = mutableListOf<String>()

    override suspend fun dismissPlacementOffer(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
    ): LibraryLessonCompletion {
        dismissedOffers += runId
        return ApiJson.decodeFromString(COMPLETION)
    }

    override suspend fun readiness(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonReadiness {
        val status = readinessStates.removeFirstOrNull() ?: throw ApiException(ApiError.Network)
        val warmUp = warmUpId?.let { "\"$it\"" } ?: "null"
        return ApiJson.decodeFromString(
            """{"alternative":null,"generationId":"$readinessGenerationId","kind":"$readinessKind","setAside":$readinessSetAside,"status":"$status","warmUpId":$warmUp}""",
        )
    }

    override suspend fun write(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonGeneration {
        writes++
        return writeResponse()
    }

    /**
     * The example lines the server has saved, by screen; [linesToWrite] are the ones the lesson's
     * first move saves, its response lost when [linesResponseLost].
     */
    private var savedLines = mapOf<String, String>()
    var linesToWrite = mapOf<String, String>()
    var linesGate: CompletableDeferred<Unit>? = null
    var linesResponseLost = false
    val lineReads = mutableListOf<String>()
    val lineWrites = mutableListOf<String>()

    override suspend fun exampleLine(
        session: AuthenticatedSession,
        stepId: String,
    ): String? {
        lineReads += stepId
        return savedLines[stepId]
    }

    override suspend fun writeExampleLines(
        session: AuthenticatedSession,
        stepId: String,
    ) {
        lineWrites += stepId
        linesGate?.await()
        savedLines = savedLines + linesToWrite
        if (linesResponseLost) throw ApiException(ApiError.Network)
    }

    override suspend fun fit(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonFit? = null
}

private fun chapterLessons(): List<PathChapterLesson> =
    listOf(LESSON_ID to "done", DONE_LESSON_ID to "done", NEXT_LESSON_ID to "upcoming").map { (id, state) ->
        ApiJson.decodeFromString(
            PathChapterLesson.serializer(),
            """{"lessonId":"$id","minutes":5,"plan":"planned","skillIds":[],"state":"$state","title":"Lesson","written":true}""",
        )
    }

class FakeChapterApi : GoalContentApi {
    var reads = 0
    var gate: CompletableDeferred<Unit>? = null

    override suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): PathGoalChapter {
        reads++
        gate?.await()
        return goalChapter().copy(lessons = chapterLessons())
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
    ): AreaPractice = error("Not used")
}
