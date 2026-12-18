package com.zoonk.android.feature.tutor

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.android.data.performOrNull
import com.zoonk.android.data.withBearer
import com.zoonk.android.feature.missions.MissionMoments
import com.zoonk.api.ApiJson
import com.zoonk.api.apis.ChaptersApi
import com.zoonk.api.apis.ExamsApi
import com.zoonk.api.apis.LanguageApi
import com.zoonk.api.apis.LessonsApi
import com.zoonk.api.apis.PlansApi
import com.zoonk.api.apis.StudySessionsApi
import com.zoonk.api.models.CreateLessonQuestionRequest
import com.zoonk.api.models.CreatedLessonQuestion
import com.zoonk.api.models.Error
import com.zoonk.api.models.LessonQuestion
import com.zoonk.api.models.LessonQuestionContext
import com.zoonk.api.models.LessonQuestionContextInput
import com.zoonk.api.models.LessonQuestionContextInputAnswer
import com.zoonk.api.models.LessonQuestionContextInputItem
import com.zoonk.api.models.LessonQuestionContextInputKind
import com.zoonk.api.models.LessonQuestionContextInputLesson
import com.zoonk.api.models.LessonQuestionContextInputStep
import com.zoonk.api.models.LessonQuestionContextKind
import com.zoonk.api.models.LessonQuestionThread
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecision
import com.zoonk.api.models.TeachingChangeDecisionInput
import com.zoonk.api.models.TutorFigure
import com.zoonk.api.models.TutorToolOffer
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.channels.trySendBlocking
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.sse.EventSource
import okhttp3.sse.EventSourceListener
import okhttp3.sse.EventSources
import java.io.IOException
import java.util.UUID
import kotlin.time.Instant

interface TutorApi {
    suspend fun learnedSuggestion(
        stepId: String,
        session: AuthenticatedSession,
    ): String?

    suspend fun decideTeachingChange(
        id: UUID,
        input: TeachingChangeDecisionInput,
        session: AuthenticatedSession,
    ): TeachingChangeDecision

    suspend fun deleteConversation(
        goalId: String,
        id: String,
        session: AuthenticatedSession,
    )

    /** A goal's buddy conversations, latest first, from [cursor] on. */
    suspend fun conversations(
        goalId: String,
        cursor: String?,
        session: AuthenticatedSession,
    ): BuddyConversationList

    /** Null before the conversation's first question. */
    suspend fun thread(
        key: TutorThreadKey,
        cursor: String?,
        session: AuthenticatedSession?,
    ): TutorThread?

    suspend fun ask(
        scope: TutorScope,
        question: String,
        suggestion: String?,
        requestId: String,
        session: AuthenticatedSession,
    ): AskedQuestion

    /** Throws [ApiException] when it's refused or the connection drops before an answer is saved. */
    fun answer(
        questionId: String,
        session: AuthenticatedSession,
    ): Flow<TutorAnswerEvent>

    suspend fun question(
        id: String,
        session: AuthenticatedSession,
    ): TutorTurn
}

/** A question stays in its chat, so a mission asking it finished plays over the chat through [moments]. */
internal class LiveTutorApi(
    private val api: ApiClients,
    private val moments: MissionMoments,
) : TutorApi {
    override suspend fun learnedSuggestion(
        stepId: String,
        session: AuthenticatedSession,
    ) = performOrNull { api.clients(session).lessons.getLearnedTutorSuggestion(stepId.id) }?.question

    override suspend fun decideTeachingChange(
        id: UUID,
        input: TeachingChangeDecisionInput,
        session: AuthenticatedSession,
    ) = perform { api.clients(session).lessons.decideTeachingChange(id, input) }

    override suspend fun deleteConversation(
        goalId: String,
        id: String,
        session: AuthenticatedSession,
    ) {
        perform { api.clients(session).plans.deleteBuddyConversation(goalId.id, id.id) }
    }

    override suspend fun conversations(
        goalId: String,
        cursor: String?,
        session: AuthenticatedSession,
    ): BuddyConversationList {
        val page = perform { api.clients(session).plans.listBuddyConversations(goalId.id, cursor) }
        return BuddyConversationList(
            page.conversations.map { BuddyConversation(it.id.toString(), it.title, it.lastAskedAt) },
            page.currentId?.toString(),
            page.nextCursor,
        )
    }

    override suspend fun thread(
        key: TutorThreadKey,
        cursor: String?,
        session: AuthenticatedSession?,
    ): TutorThread? {
        val clients = api.clients(session)
        val page = cursor?.let(UUID::fromString)
        val thread =
            performOrNull {
                when (key) {
                    is TutorThreadKey.Plan -> {
                        clients.plans.getBuddyConversationQuestionThread(
                            key.goalId.id,
                            key.conversationId.id,
                            PlansApi.ContextKindGetBuddyConversationQuestionThread.PLAN,
                            page,
                        )
                    }

                    is TutorThreadKey.Subject -> {
                        clients.plans.getSubjectQuestionThread(
                            key.goalId.id,
                            key.subjectKey,
                            PlansApi.ContextKindGetSubjectQuestionThread.SUBJECT,
                            page,
                        )
                    }

                    is TutorThreadKey.Chapter -> {
                        clients.chapters.getChapterQuestionThread(
                            key.chapterId.id,
                            ChaptersApi.ContextKindGetChapterQuestionThread.CHAPTER,
                            page,
                        )
                    }

                    is TutorThreadKey.Mock -> {
                        clients.exams.getMockQuestionThread(key.blockId.id, ExamsApi.ContextKindGetMockQuestionThread.MOCK, page)
                    }

                    is TutorThreadKey.Lesson -> {
                        clients.lessons.getLessonQuestionThread(
                            key.lessonId.id,
                            LessonsApi.ContextKindGetLessonQuestionThread.LESSON,
                            page,
                        )
                    }

                    is TutorThreadKey.Step -> {
                        clients.lessons.getLessonQuestionThread(
                            key.lessonId.id,
                            cursor = page,
                            stepId = key.stepId.id,
                            mistakeId = key.mistakeId?.id,
                        )
                    }

                    is TutorThreadKey.Item -> {
                        clients.studySessions.getItemQuestionThread(
                            itemId = key.itemId.id,
                            contextKind = StudySessionsApi.ContextKindGetItemQuestionThread.ITEM,
                            cursor = page,
                            mistakeId = key.mistakeId?.id,
                        )
                    }

                    is TutorThreadKey.Call -> {
                        clients.language.getLanguageConversationQuestionThread(
                            conversationId = key.callId.id,
                            contextKind = LanguageApi.ContextKindGetLanguageConversationQuestionThread.CALL,
                            cursor = page,
                        )
                    }
                }
            }
        return thread?.let(::thread)
    }

    override suspend fun ask(
        scope: TutorScope,
        question: String,
        suggestion: String?,
        requestId: String,
        session: AuthenticatedSession,
    ): AskedQuestion {
        val clients = api.clients(session)
        val request =
            CreateLessonQuestionRequest(
                context = scope.context,
                question = question,
                requestId = UUID.fromString(requestId),
                suggestion = suggestion?.let { id -> CreateLessonQuestionRequest.Suggestion.entries.first { it.value == id } },
            )
        val created =
            perform {
                when (scope) {
                    is TutorScope.Plan -> clients.plans.createBuddyConversationQuestion(scope.goalId.id, scope.conversationId.id, request)
                    is TutorScope.Subject -> clients.plans.createSubjectQuestion(scope.goalId.id, scope.subjectKey, request)
                    is TutorScope.Chapter -> clients.chapters.createChapterQuestion(scope.chapterId.id, request)
                    is TutorScope.Mock -> clients.exams.createMockQuestion(scope.blockId.id, request)
                    is TutorScope.Lesson -> clients.lessons.createLessonQuestion(scope.lessonId.id, request)
                    is TutorScope.Step -> clients.lessons.createLessonQuestion(scope.lessonId.id, request)
                    is TutorScope.Answer -> clients.lessons.createLessonQuestion(scope.lessonId.id, request)
                    is TutorScope.Item -> clients.studySessions.createItemQuestion(scope.itemId.id, request)
                    is TutorScope.Call -> clients.language.createLanguageConversationQuestion(scope.callId.id, request)
                }
            }
        moments.hear(created.onboardingMissions)
        return AskedQuestion(turn(created), created.missionMoment)
    }

    override fun answer(
        questionId: String,
        session: AuthenticatedSession,
    ): Flow<TutorAnswerEvent> =
        callbackFlow {
            val url =
                api.baseUrl
                    .newBuilder()
                    .addPathSegments("questions/$questionId/answers")
                    .build()
            val request =
                Request
                    .Builder()
                    .url(url)
                    .post("".toRequestBody())
                    .build()
            var saved = false
            var answered = false
            val listener =
                object : EventSourceListener() {
                    override fun onEvent(
                        eventSource: EventSource,
                        id: String?,
                        type: String?,
                        data: String,
                    ) {
                        if (data == DONE) return
                        val chunk =
                            try {
                                ApiJson.decodeFromString<AnswerChunk>(data)
                            } catch (e: SerializationException) {
                                return
                            }
                        if (chunk.type == "error") {
                            close(ApiException(ApiError.Unavailable))
                            return
                        }
                        val event = answerEvent(chunk) ?: return
                        if (event is TutorAnswerEvent.Finish) saved = true
                        if (event is TutorAnswerEvent.Text && event.delta.isNotEmpty()) answered = true
                        trySendBlocking(event)
                    }

                    override fun onClosed(eventSource: EventSource) {
                        close(if (saved || answered) null else ApiException(ApiError.Unavailable))
                    }

                    override fun onFailure(
                        eventSource: EventSource,
                        t: Throwable?,
                        response: Response?,
                    ) {
                        // An answer saved before the connection dropped still counts.
                        close(if (saved) null else refusal(t, response))
                    }
                }
            val source = EventSources.createFactory(api.streamingHttp.withBearer(session.bearerToken)).newEventSource(request, listener)
            awaitClose { source.cancel() }
        }

    override suspend fun question(
        id: String,
        session: AuthenticatedSession,
    ): TutorTurn = turn(perform { api.clients(session).lessons.getLessonQuestion(id.id) })
}

private val String.id: UUID get() = UUID.fromString(this)

private const val DONE = "[DONE]"

/** An AI SDK UI message chunk; the parts the conversation doesn't read decode to nothing. */
@Serializable
private class AnswerChunk(
    val type: String,
    val delta: String? = null,
    val data: JsonElement? = null,
)

/** A part that doesn't decode is skipped, as main skips it. */
private fun answerEvent(chunk: AnswerChunk): TutorAnswerEvent? {
    val data = chunk.data
    return try {
        when (chunk.type) {
            "text-delta" -> {
                chunk.delta?.let(TutorAnswerEvent::Text)
            }

            "finish" -> {
                TutorAnswerEvent.Finish
            }

            "data-saved-answer" -> {
                (data as? JsonObject)
                    ?.get("answer")
                    ?.jsonPrimitive
                    ?.content
                    ?.let(TutorAnswerEvent::SavedAnswer)
            }

            "data-teaching-change" -> {
                data?.let { TutorAnswerEvent.Teaching(ApiJson.decodeFromJsonElement<TeachingChange>(it)) }
            }

            "data-figure" -> {
                data?.let { TutorAnswerEvent.Drawing(ApiJson.decodeFromJsonElement<TutorFigure>(it)) }
            }

            "data-plan-change" -> {
                data?.let { TutorAnswerEvent.Proposed(ApiJson.decodeFromJsonElement<PlanChange>(it)) }
            }

            "data-plan-changes-replaced" -> {
                data?.let { TutorAnswerEvent.Replaced(ApiJson.decodeFromJsonElement<ReplacedChanges>(it).ids) }
            }

            "data-tool-offer" -> {
                data?.let { TutorAnswerEvent.Offered(ApiJson.decodeFromJsonElement<TutorToolOffer>(it)) }
            }

            "data-memory" -> {
                data?.let { TutorAnswerEvent.Remembered(ApiJson.decodeFromJsonElement<List<TutorMemoryChange>>(it)) }
            }

            else -> {
                null
            }
        }
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }
}

@Serializable
private class ReplacedChanges(
    val ids: List<String>,
)

/** A refusal (a help limit, Plus required) comes as the response's error body. */
private fun refusal(
    t: Throwable?,
    response: Response?,
): ApiException {
    if (response == null || response.isSuccessful) {
        return ApiException(if (t is IOException) ApiError.Network else ApiError.Unavailable)
    }
    val error =
        try {
            response.body.string().let { ApiJson.decodeFromString<Error>(it).error }
        } catch (e: SerializationException) {
            null
        } catch (e: IOException) {
            null
        }
    val kind =
        when (response.code) {
            401 -> ApiError.Unauthorized
            404 -> ApiError.NotFound
            else -> ApiError.Unavailable
        }
    return ApiException(kind, error?.code, response.code, error?.details)
}

private val TutorScope.context: LessonQuestionContextInput
    get() =
        when (this) {
            is TutorScope.Plan -> {
                screen(LessonQuestionContextInputKind.Kind.PLAN)
            }

            is TutorScope.Subject -> {
                screen(LessonQuestionContextInputKind.Kind.SUBJECT)
            }

            is TutorScope.Chapter -> {
                screen(LessonQuestionContextInputKind.Kind.CHAPTER)
            }

            is TutorScope.Mock -> {
                screen(LessonQuestionContextInputKind.Kind.MOCK)
            }

            is TutorScope.Call -> {
                screen(LessonQuestionContextInputKind.Kind.CALL)
            }

            is TutorScope.Lesson -> {
                LessonQuestionContextInput.LessonQuestionContextInputLessonValue(
                    LessonQuestionContextInputLesson(
                        LessonQuestionContextInputLesson.Kind.LESSON,
                        stepIds.map(UUID::fromString).takeIf { it.isNotEmpty() },
                    ),
                )
            }

            is TutorScope.Step -> {
                LessonQuestionContextInput.LessonQuestionContextInputStepValue(
                    LessonQuestionContextInputStep(
                        LessonQuestionContextInputStep.Kind.STEP,
                        stepId.id,
                        stepNumber.toLong(),
                        mistakeId = mistakeId?.id,
                    ),
                )
            }

            is TutorScope.Answer -> {
                LessonQuestionContextInput.LessonQuestionContextInputAnswerValue(
                    LessonQuestionContextInputAnswer(
                        answer,
                        LessonQuestionContextInputAnswer.Kind.ANSWER,
                        stepId.id,
                        stepNumber.toLong(),
                        mistakeId = mistakeId?.id,
                    ),
                )
            }

            is TutorScope.Item -> {
                LessonQuestionContextInput.LessonQuestionContextInputItemValue(
                    LessonQuestionContextInputItem(
                        answered,
                        LessonQuestionContextInputItem.Kind.ITEM,
                        blockId?.id,
                        mistakeId = mistakeId?.id,
                    ),
                )
            }
        }

private fun screen(kind: LessonQuestionContextInputKind.Kind) =
    LessonQuestionContextInput.LessonQuestionContextInputKindValue(LessonQuestionContextInputKind(kind))

private fun thread(thread: LessonQuestionThread) = TutorThread(thread.questions.map(::turn), thread.hasMore, thread.nextCursor?.toString())

private fun turn(question: LessonQuestion) =
    with(question) { turn(id, this.question, answer, status.value, createdAt, context, planChange, toolOffer, teachingChange, figure) }

private fun turn(question: CreatedLessonQuestion) =
    with(question) { turn(id, this.question, answer, status.value, createdAt, context, planChange, toolOffer, teachingChange, figure) }

private fun turn(
    id: UUID,
    question: String,
    answer: String?,
    status: String,
    createdAt: Instant,
    context: LessonQuestionContext,
    planChange: PlanChange?,
    toolOffer: TutorToolOffer?,
    teachingChange: TeachingChange?,
    figure: TutorFigure?,
) = TutorTurn(
    id = id.toString(),
    question = question,
    answer = answer,
    status = TutorTurn.Status.entries.firstOrNull { it.name.equals(status, ignoreCase = true) } ?: TutorTurn.Status.Failed,
    createdAt = createdAt,
    about = about(context),
    topic = topic(context),
    stepId =
        when (context) {
            is LessonQuestionContext.LessonQuestionContextStepValue -> context.value.stepId?.toString()
            is LessonQuestionContext.LessonQuestionContextAnswerValue -> context.value.stepId?.toString()
            else -> null
        },
    teachingChange = teachingChange,
    figure = figure,
    planChange = planChange,
    toolOffer = toolOffer,
)

private fun topic(context: LessonQuestionContext): String =
    when (context) {
        is LessonQuestionContext.LessonQuestionContextItemValue -> {
            itemTopic(context.value.answered)
        }

        is LessonQuestionContext.LessonQuestionContextStepValue -> {
            stepTopic(
                TutorTurn.About.Step,
                context.value.stepId?.toString(),
                context.value.stepNumber,
            )
        }

        is LessonQuestionContext.LessonQuestionContextAnswerValue -> {
            stepTopic(
                TutorTurn.About.Answer,
                context.value.stepId?.toString(),
                context.value.stepNumber,
            )
        }

        else -> {
            about(context).name
        }
    }

private fun about(context: LessonQuestionContext): TutorTurn.About =
    when (context) {
        is LessonQuestionContext.LessonQuestionContextUnknownValue -> {
            TutorTurn.About.Lesson
        }

        is LessonQuestionContext.LessonQuestionContextLessonValue -> {
            TutorTurn.About.Lesson
        }

        is LessonQuestionContext.LessonQuestionContextItemValue -> {
            if (context.value.answered) TutorTurn.About.Answer else TutorTurn.About.Item
        }

        is LessonQuestionContext.LessonQuestionContextStepValue -> {
            TutorTurn.About.Step
        }

        is LessonQuestionContext.LessonQuestionContextAnswerValue -> {
            TutorTurn.About.Answer
        }

        is LessonQuestionContext.LessonQuestionContextKindValue -> {
            when (context.value.kind) {
                LessonQuestionContextKind.Kind.CHAPTER -> TutorTurn.About.Chapter
                LessonQuestionContextKind.Kind.PLAN -> TutorTurn.About.Plan
                LessonQuestionContextKind.Kind.MOCK -> TutorTurn.About.Mock
                LessonQuestionContextKind.Kind.SUBJECT -> TutorTurn.About.Subject
                LessonQuestionContextKind.Kind.CALL -> TutorTurn.About.Call
            }
        }
    }
