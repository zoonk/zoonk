package com.zoonk.android.feature.mistakes

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionSource
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MistakePractice
import com.zoonk.api.models.MistakePracticeAnswerInput
import com.zoonk.api.models.MistakePracticeCompletion
import com.zoonk.api.models.MistakePracticeFeedback
import com.zoonk.api.models.MistakePracticeFinishInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File
import java.util.UUID

internal const val FIRST_MISTAKE = "7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
internal const val SECOND_MISTAKE = "9b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
internal const val OTHER_MISTAKE = "ab4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

internal fun practiceQuestion(
    itemId: String,
    vararg fields: Pair<String, Any?>,
) = fixture("mistake-practice-question", "itemId" to itemId, *fields)

internal fun drill(
    kind: String,
    lesson: JsonObject? = null,
) = JsonObject(mapOf("kind" to JsonPrimitive(kind), "lesson" to (lesson ?: JsonNull)))

internal fun practiceEntry(
    mistakeId: String,
    vararg questions: JsonObject,
    drill: JsonObject = drill("retry"),
) = fixture(
    "mistake-practice-entry",
    "mistakeId" to mistakeId,
    "questions" to JsonArray(questions.toList()),
    "drill" to drill,
    "showing" to showing(mistakeId),
)

internal fun showing(mistakeId: String) = "mistake:$mistakeId:1"

/** A mistake from a lesson screen this app can't show: a code runner in a language the build doesn't list. */
internal fun unplayableLessonEntry(mistakeId: String = UNPLAYABLE_MISTAKE): JsonObject {
    val entry = fixture("mistake-practice-lesson-entry", "mistakeId" to mistakeId, "showing" to showing(mistakeId))
    val lesson = entry.getValue("lesson").jsonObject
    val runner =
        ApiJson.parseToJsonElement(
            """
            {"id":"6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","kind":"activity","position":2,"skillId":null,"citation":null,
             "image":null,"imagePending":false,"marks":null,"picture":null,"baseMap":null,"minTolerance":null,"roundedAnswer":null,
             "content":{"template":"codeRunner","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
             "fields":{"language":"go","editableLines":[1],"expectedOutput":"1","mistakes":[],
             "starterCode":"fmt.Println(0)","solution":"fmt.Println(1)"}}}
            """.trimIndent(),
        )
    return JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to runner))))
}

internal const val UNPLAYABLE_MISTAKE = "8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

internal fun practice(vararg entries: JsonObject): MistakePractice =
    ApiJson.decodeFromJsonElement(
        JsonObject(
            mapOf(
                "practice" to JsonArray(entries.toList()),
                "trueFalseLabels" to JsonPrimitive("trueFalse"),
            ),
        ),
    )

internal fun practiceFeedback(
    isCorrect: Boolean = true,
    fixed: Boolean = false,
    fixedMistakeIds: List<String> = emptyList(),
    answerId: String = UUID.randomUUID().toString(),
    requiresLaterDay: Boolean = false,
): MistakePracticeFeedback =
    decodeFixture(
        "mistake-practice-feedback",
        "answerId" to answerId,
        "isCorrect" to isCorrect,
        "fixed" to fixed,
        "fixedMistakeIds" to JsonArray(fixedMistakeIds.map(::JsonPrimitive)),
        "mistakeStatus" to if (fixed) "fixed" else "open",
        "requiresLaterDay" to requiresLaterDay,
    )

internal fun completion(
    correct: Int = 1,
    total: Int = 2,
    hasMorePractice: Boolean = false,
): MistakePracticeCompletion =
    decodeFixture("mistake-practice-completion", "correct" to correct, "total" to total, "hasMorePractice" to hasMorePractice)

internal class FakeMistakesApi(
    var read: MistakePractice,
    var answer: suspend (MistakePracticeAnswerInput) -> MistakePracticeFeedback = { practiceFeedback() },
    var finish: suspend (MistakePracticeFinishInput) -> MistakePracticeCompletion = { completion() },
) : MistakesApi {
    val rawAnswers = mutableListOf<MistakePracticeAnswerInput>()
    val answers get() = rawAnswers.map { (it as MistakePracticeAnswerInput.MistakePracticeAnswerInputAnyOfValue).value }
    val finishes = mutableListOf<MistakePracticeFinishInput>()

    override suspend fun practice(
        session: AuthenticatedSession,
        key: PracticeKey,
        timeZone: String,
    ) = read

    override suspend fun answer(
        session: AuthenticatedSession,
        mistakeId: UUID,
        input: MistakePracticeAnswerInput,
    ): MistakePracticeFeedback {
        rawAnswers += input
        return answer(input)
    }

    override suspend fun speak(
        session: AuthenticatedSession,
        mistakeId: UUID,
        stepId: UUID,
        recording: com.zoonk.android.feature.audio.VoiceRecording,
        attemptId: UUID,
        key: PracticeKey,
        answerIds: List<UUID>,
        timeZone: String,
        practiceDurationMs: Long,
    ): com.zoonk.api.models.SpokenAnswerGrade = error("No spoken fixture")

    override suspend fun finish(
        session: AuthenticatedSession,
        input: MistakePracticeFinishInput,
    ): MistakePracticeCompletion {
        finishes += input
        return finish(input)
    }
}

internal fun practiceViewModel(
    cache: AppCache,
    api: FakeMistakesApi,
    clock: () -> Long = { 0L },
    saved: androidx.lifecycle.SavedStateHandle = androidx.lifecycle.SavedStateHandle(),
    choices: TodayChoices = noChoices(),
    sessions: SessionSource = FakeSession(null),
    key: PracticeKey = PracticeKey(goalId = null),
    sessionId: UUID? = null,
    steps: com.zoonk.android.feature.player.SessionSteps? = null,
): MistakePracticeViewModel {
    val store = MistakesStore(api, cache) { "UTC" }
    return MistakePracticeViewModel(key, store, choices, sessions, saved, clock, sessionId, steps)
}

/** A learner who hasn't chosen anything for the day; drafts that no account opened are never read from disk. */
internal fun noChoices() = TodayChoices(DraftStore(File("unused"), CoroutineScope(SupervisorJob())))

internal fun MistakePracticeViewModel.started() =
    runBlocking { practice.load() }.let {
        begin((practice.state.value as LoadState.Loaded).value)
        requireNotNull(state.value)
    }
