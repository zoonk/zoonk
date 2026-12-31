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
import com.zoonk.api.models.MistakeIdeasInput
import com.zoonk.api.models.MistakePlaceInput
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
    ideasFirst: Boolean = false,
) = fixture(
    "mistake-practice-entry",
    "mistakeId" to mistakeId,
    "questions" to JsonArray(questions.toList()),
    "drill" to drill,
    "ideasFirst" to ideasFirst,
    "showing" to showing(mistakeId),
)

internal fun showing(mistakeId: String) = "mistake:$mistakeId:1"

/** A mistake from a lesson screen this app can't show: an activity drawn by a canvas the build doesn't have. */
internal fun unplayableLessonEntry(mistakeId: String = UNPLAYABLE_MISTAKE): JsonObject {
    val entry = fixture("mistake-practice-lesson-entry", "mistakeId" to mistakeId, "showing" to showing(mistakeId))
    val lesson = entry.getValue("lesson").jsonObject
    val unplayable =
        ApiJson.parseToJsonElement(
            """
            {"id":"6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","kind":"activity","position":2,"skillId":null,"citation":null,
             "image":null,"imagePending":false,"marks":null,"picture":null,"baseMap":null,"minTolerance":null,"roundedAnswer":null,"offersSolution":true,
             "content":{"template":"futureCanvas","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
             "fields":{"cells":[1,2,3]}}}
            """.trimIndent(),
        )
    return JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to unplayable))))
}

internal const val UNPLAYABLE_MISTAKE = "8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

internal fun practice(vararg entries: JsonObject): MistakePractice =
    ApiJson.decodeFromJsonElement(
        JsonObject(
            mapOf(
                "roundId" to JsonPrimitive(UUID.randomUUID().toString()),
                "progress" to JsonArray(emptyList()),
                "practice" to JsonArray(entries.toList()),
                "trueFalseLabels" to JsonPrimitive("trueFalse"),
            ),
        ),
    )

internal fun practiceFeedback(
    isCorrect: Boolean = true,
    answerId: String = UUID.randomUUID().toString(),
): MistakePracticeFeedback =
    decodeFixture(
        "mistake-practice-feedback",
        "answerId" to answerId,
        "isCorrect" to isCorrect,
    )

internal fun completion(hasMorePractice: Boolean = false): MistakePracticeCompletion =
    decodeFixture("mistake-practice-completion", "hasMorePractice" to hasMorePractice)

internal class FakeMistakesApi(
    var read: MistakePractice,
    var answer: suspend (MistakePracticeAnswerInput) -> MistakePracticeFeedback = { practiceFeedback() },
    var finish: suspend (MistakePracticeFinishInput) -> MistakePracticeCompletion = { completion() },
    var speak: suspend () -> com.zoonk.api.models.SpokenAnswerGrade = { error("No spoken fixture") },
) : MistakesApi {
    val rawAnswers = mutableListOf<MistakePracticeAnswerInput>()

    /** Each take's `usedHelp`: null when the line was in view. */
    val takesHelped = mutableListOf<Boolean?>()
    val answers get() = rawAnswers.map { (it as MistakePracticeAnswerInput.MistakePracticeAnswerInputItemValue).value }
    val ideas = mutableListOf<MistakeIdeasInput>()
    val finishes = mutableListOf<MistakePracticeFinishInput>()

    val places = mutableListOf<MistakePlaceInput>()

    override suspend fun place(
        session: AuthenticatedSession,
        input: MistakePlaceInput,
    ) {
        places += input
    }

    override suspend fun practice(
        session: AuthenticatedSession,
        key: PracticeKey,
        timeZone: String,
    ) = read

    override suspend fun acknowledgeIdeas(
        session: AuthenticatedSession,
        input: MistakeIdeasInput,
    ) {
        ideas += input
    }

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
        roundId: UUID,
        answerIds: List<UUID>,
        timeZone: String,
        practiceDurationMs: Long,
        usedHelp: Boolean?,
    ): com.zoonk.api.models.SpokenAnswerGrade {
        takesHelped += usedHelp
        return speak()
    }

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
    takes: com.zoonk.android.feature.audio.SpokenTakeApi? = null,
): MistakePracticeViewModel {
    val store = MistakesStore(api, cache) { "UTC" }
    val spokenTakes =
        takes?.let {
            com.zoonk.android.feature.audio
                .SpokenTakes(it, cache)
        }
    return MistakePracticeViewModel(key, store, choices, sessions, saved, clock, takes = spokenTakes)
}

/** A mistake made on a spoken screen, replayed as the learner said it. [tiles] are the bank to build it from, which makes it one to say from memory. */
internal fun spokenLessonEntry(
    mistakeId: String,
    tiles: List<String>? = null,
): JsonObject {
    val entry = fixture("mistake-practice-lesson-entry", "mistakeId" to mistakeId, "showing" to showing(mistakeId))
    val lesson = entry.getValue("lesson").jsonObject
    val content =
        JsonObject(
            mapOf(
                "language" to JsonPrimitive("es"),
                "prompt" to JsonPrimitive("Say that you're hungry"),
                "targetText" to JsonPrimitive("Tengo hambre"),
            ),
        )
    val covered =
        tiles
            .orEmpty()
            .map { word ->
                JsonObject(
                    mapOf(
                        "audioUrl" to JsonNull,
                        "romanization" to JsonNull,
                        "translation" to JsonNull,
                        "word" to JsonPrimitive(word),
                    ),
                )
            }.let {
                if (tiles == null) emptyMap() else mapOf("fromMemory" to JsonObject(mapOf("tiles" to JsonArray(it))))
            }
    val step =
        JsonObject(lesson.getValue("step").jsonObject + mapOf("kind" to JsonPrimitive("spokenAnswer"), "content" to content) + covered)
    return JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to step))))
}

/** A replayed take's grade: [disputeId] while it's wrong and not counted yet, with the run's [feedback]. */
internal fun spokenReplayGrade(
    feedback: MistakePracticeFeedback,
    disputeId: String? = null,
): com.zoonk.api.models.SpokenAnswerGrade =
    ApiJson.decodeFromJsonElement(
        JsonObject(
            mapOf(
                "attemptId" to JsonPrimitive(feedback.answerId?.toString() ?: UUID.randomUUID().toString()),
                "disputeId" to (disputeId?.let(::JsonPrimitive) ?: JsonNull),
                "explanation" to JsonNull,
                "isCorrect" to JsonPrimitive(feedback.isCorrect),
                "practice" to ApiJson.encodeToJsonElement(MistakePracticeFeedback.serializer(), feedback),
                "score" to JsonPrimitive(if (feedback.isCorrect) 1 else 0),
                "transcript" to JsonPrimitive("Tengo ambre"),
                "words" to JsonArray(emptyList()),
                "wordsToPractice" to JsonArray(emptyList()),
            ),
        ),
    )

/** A learner who hasn't chosen anything for the day; drafts that no account opened are never read from disk. */
internal fun noChoices() = TodayChoices(DraftStore(File("unused"), CoroutineScope(SupervisorJob())))

internal fun MistakePracticeViewModel.started() =
    runBlocking { practice.load() }.let {
        begin((practice.state.value as LoadState.Loaded).value)
        requireNotNull(state.value)
    }
