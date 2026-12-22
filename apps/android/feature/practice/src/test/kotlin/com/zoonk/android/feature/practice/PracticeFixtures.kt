package com.zoonk.android.feature.practice

import android.content.Context
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.data.waitFor
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.mistakes.noChoices
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.feature.practice.block.BlockKey
import com.zoonk.android.feature.practice.block.QuestionBlockApi
import com.zoonk.android.feature.practice.block.QuestionBlockStore
import com.zoonk.android.feature.practice.block.QuestionBlockViewModel
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.tutor.TutorThread
import com.zoonk.android.feature.tutor.TutorThreadKey
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppText
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.SayItListeningInput
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockCompletionInput
import com.zoonk.api.models.StudyBlockDetail
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import java.util.UUID

private const val PRACTICE_SESSION = "1b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
private const val PRACTICE_BLOCK = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

internal fun strings(vararg values: String) = JsonArray(values.map(::JsonPrimitive))

internal fun ComposeContentTestRule.signedInApp(
    context: Context,
    vararg threads: TutorThreadKey,
): AppContainer {
    val app = AppContainer.preview(context, account = account(ANA))
    app.scope.launch { app.sessions.restore() }
    waitFor { app.sessions.state.value is SessionState.SignedIn }
    app.learnerSummary.summary.replace(learnerSummary())
    threads.forEach { app.tutor.threads[it].replace(TutorThread.Empty) }
    return app
}

internal const val IDEAS_LESSON = "cb4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

internal val PASSAGE =
    JsonObject(
        mapOf(
            "count" to JsonPrimitive(2),
            "id" to JsonPrimitive("6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"),
            "kind" to JsonPrimitive("text"),
            "listening" to JsonNull,
            "position" to JsonPrimitive(0),
            "source" to JsonPrimitive("Adapted from IBGE"),
            "text" to
                JsonPrimitive(
                    "Recife grew along its rivers. Merchants built warehouses where the tide reached, and the port tied the city to the sea for three centuries.",
                ),
            "title" to JsonPrimitive("The port of Recife"),
            "visual" to JsonNull,
        ),
    )

internal fun blockQuestion(
    itemId: String,
    vararg fields: Pair<String, Any?>,
) = fixture("checkpoint-question", "itemId" to itemId, *fields)

internal fun blockDetail(questions: List<JsonObject>): StudyBlockDetail =
    ApiJson.decodeFromJsonElement(
        JsonObject(
            mapOf(
                "block" to fixture("study-block", "id" to PRACTICE_BLOCK, "status" to "active", "kind" to "practice"),
                "hints" to JsonPrimitive(true),
                "questions" to JsonArray(questions),
                "trueFalseLabels" to JsonPrimitive("trueFalse"),
            ),
        ),
    )

internal fun studyFeedback(
    isCorrect: Boolean,
    explanation: String? = null,
    streak: Int = 0,
): StudyAnswerFeedback =
    ApiJson.decodeFromString(
        StudyAnswerFeedback.serializer(),
        """{"blank":false,"correctAnswer":{"selectedIndex":0},"explanation":${explanation?.let {
            ApiJson.encodeToString(
                JsonElement.serializer(),
                JsonPrimitive(it),
            )
        } ?: "null"},
        |"hyperdrive":{"level":1,"streak":$streak},"isCorrect":$isCorrect,"mistakeFixed":false,"reinforcementLessons":null,
        |"savedToNotebook":${!isCorrect},"transcript":null,"trap":null,"workedSteps":[]}
        """.trimMargin(),
    )

/** A runner over [detail] whose answers get [feedback] and whose finish fails. */
internal fun practiceViewModel(
    cache: AppCache,
    detail: StudyBlockDetail,
    feedback: (StudyAnswerInput) -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) },
): QuestionBlockViewModel = QuestionBlockViewModel(practiceKey, practiceStore(cache, detail, feedback), noChoices(), FakeSession(null))

internal val practiceKey = BlockKey(UUID.fromString(PRACTICE_SESSION), UUID.fromString(PRACTICE_BLOCK))

internal fun practiceStore(
    cache: AppCache,
    detail: StudyBlockDetail,
    feedback: (StudyAnswerInput) -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) },
): QuestionBlockStore {
    val api =
        object : QuestionBlockApi {
            override suspend fun block(
                session: AuthenticatedSession,
                key: BlockKey,
            ) = detail

            override suspend fun answer(
                session: AuthenticatedSession,
                key: BlockKey,
                input: StudyAnswerInput,
            ) = feedback(input)

            override suspend fun finish(
                session: AuthenticatedSession,
                key: BlockKey,
                input: StudyBlockCompletionInput,
            ): StudyBlockCompletion = error("Not used")

            override suspend fun speakSayIt(
                session: AuthenticatedSession,
                key: BlockKey,
                stepId: UUID,
                recording: VoiceRecording,
                attemptId: UUID,
                timeZone: String,
            ): SpokenAnswerGrade = error("Not used")

            override suspend fun listenSayIt(
                session: AuthenticatedSession,
                key: BlockKey,
                input: SayItListeningInput,
            ): LessonStepCheckResult = error("Not used")
        }
    return QuestionBlockStore(api, cache) { "UTC" }
}

/** Loads the block and starts its run, as the screen does once its questions show. */
internal fun QuestionBlockViewModel.started() =
    runBlocking { block.load() }.let {
        begin((block.state.value as LoadState.Loaded).value)
        requireNotNull(read.value)
    }

/** The button that asks Zu about what's shown, whichever thing it names ("Ask Zu about this screen"). */
fun asksZu(): SemanticsMatcher =
    listOf(
        R.string.tutor_ask,
        R.string.tutor_ask_answer,
        R.string.tutor_ask_question,
        R.string.tutor_ask_screen,
    ).map { hasAppText(it, appString(R.string.buddy_name_zu)) }
        .reduce(SemanticsMatcher::or)
        .and(SemanticsMatcher.keyIsDefined(SemanticsProperties.ContentDescription))
