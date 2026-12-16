package com.zoonk.android.feature.conversation

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.Written
import com.zoonk.android.data.perform
import com.zoonk.android.data.performWritten
import com.zoonk.android.data.recode
import com.zoonk.android.feature.livecall.CallReservation
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.CallPage
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationCompletionInput
import com.zoonk.api.models.LanguageConversationStartInput
import com.zoonk.api.models.LanguageConversationStartInputCheckpoint
import com.zoonk.api.models.LanguageConversationStartInputPersonal
import com.zoonk.api.models.LanguageConversationStartInputPractice
import java.util.UUID

sealed interface CallRequest {
    val input: LanguageConversationStartInput

    data class Practice(
        val chapterId: UUID,
        val goalId: UUID?,
        val minutes: Long,
        val previewId: UUID,
    ) : CallRequest {
        override val input
            get() =
                LanguageConversationStartInput.LanguageConversationStartInputPracticeValue(
                    LanguageConversationStartInputPractice(
                        chapterId = chapterId,
                        kind = LanguageConversationStartInputPractice.Kind.PRACTICE,
                        minutes = minutes.toDouble(),
                        goalId = goalId,
                        previewId = previewId,
                    ),
                )
    }

    data class Checkpoint(
        val blockId: UUID,
    ) : CallRequest {
        override val input
            get() =
                LanguageConversationStartInput.LanguageConversationStartInputCheckpointValue(
                    LanguageConversationStartInputCheckpoint(blockId, LanguageConversationStartInputCheckpoint.Kind.CHECKPOINT),
                )
    }

    data class Personal(
        val goalId: UUID,
        val scenarioId: UUID,
        val minutes: Long,
    ) : CallRequest {
        override val input
            get() =
                LanguageConversationStartInput.LanguageConversationStartInputPersonalValue(
                    LanguageConversationStartInputPersonal(
                        goalId = goalId,
                        scenarioId = scenarioId,
                        minutes = minutes.toDouble(),
                        kind = LanguageConversationStartInputPersonal.Kind.PERSONAL,
                    ),
                )
    }
}

sealed interface CallStart {
    data class Started(
        val conversationId: UUID,
    ) : CallStart

    data object Prepared : CallStart

    data object Changed : CallStart

    data class Writing(
        val generationId: String,
    ) : CallStart

    data class Limited(
        val limit: Limit.Reached,
    ) : CallStart

    data object Failed : CallStart

    /** Calls are paused for everyone. */
    data object Paused : CallStart

    /** An exam speaking task needs a subscription now; its paper reads again, locked. */
    data object PlusRequired : CallStart
}

sealed interface CallCompletion {
    data class Completed(
        val conversation: CompletedLanguageConversation,
    ) : CallCompletion

    data object Ended : CallCompletion

    data object TakenOver : CallCompletion

    data object Failed : CallCompletion
}

/** The public API's conversation operations. */
interface ConversationApi {
    suspend fun page(
        session: AuthenticatedSession?,
        source: CallPreparation,
    ): CallPage

    suspend fun prepare(
        session: AuthenticatedSession,
        input: CallPreparation,
    ): Written<CallPage>

    /** Null when there's no call to show (main's not-found). */
    suspend fun conversation(
        session: AuthenticatedSession?,
        id: UUID,
    ): LanguageConversation?

    /** What a checkpoint's call is now: its intro, being prepared, ready, or not a call at all. */
    suspend fun checkpointCall(
        session: AuthenticatedSession?,
        blockId: UUID,
    ): LanguageCheckpointCall

    suspend fun start(
        session: AuthenticatedSession,
        request: CallRequest,
    ): Written<UUID>

    suspend fun complete(
        session: AuthenticatedSession,
        id: UUID,
        input: LanguageConversationCompletionInput,
    ): CompletedLanguageConversation
}

class LiveConversationApi(
    private val api: ApiClients,
) : ConversationApi {
    override suspend fun page(
        session: AuthenticatedSession?,
        source: CallPreparation,
    ): CallPage =
        perform {
            api.clients(session).language.getCallPage(
                kind =
                    com.zoonk.api.apis.LanguageApi.KindGetCallPage
                        .valueOf(source.kind.name),
                chapterId = source.chapterId,
                goalId = source.goalId,
                task = source.task,
                scenarioId = source.scenarioId,
            )
        }

    override suspend fun prepare(
        session: AuthenticatedSession,
        input: CallPreparation,
    ) = performWritten { api.clients(session).language.prepareCall(input) }

    override suspend fun conversation(
        session: AuthenticatedSession?,
        id: UUID,
    ): LanguageConversation? =
        try {
            perform { api.clients(session).language.getLanguageConversation(id) }
        } catch (e: ApiException) {
            // A conversation that isn't a call (422) is as missing as one that isn't there.
            if (e.status == UNPROCESSABLE) null else throw e
        }

    override suspend fun checkpointCall(
        session: AuthenticatedSession?,
        blockId: UUID,
    ) = perform { api.clients(session).language.getLanguageCheckpointCall(blockId) }

    override suspend fun start(
        session: AuthenticatedSession,
        request: CallRequest,
    ): Written<UUID> =
        when (val started = performWritten { api.clients(session).language.startLanguageConversation(request.input) }) {
            is Written.Ready -> Written.Ready(started.value.conversationId)
            is Written.Writing -> started
        }

    override suspend fun complete(
        session: AuthenticatedSession,
        id: UUID,
        input: LanguageConversationCompletionInput,
    ) = perform { api.streamingClients(session).language.completeLanguageConversation(id, input) }

    private companion object {
        const val UNPROCESSABLE = 422
    }
}

private val CHANGED = setOf("BLOCK_FINISHED", "NOT_LANGUAGE")

/** A call's start the API refused on purpose, as the screen says it; null for a failure. */
private fun MutationResult.Failed.refusedStart(): CallStart? =
    when (val refused = CallReservation.refused(code, details)) {
        is CallReservation.Limited -> CallStart.Limited(refused.limit)
        CallReservation.CallsPaused -> CallStart.Paused
        CallReservation.PlusRequired -> CallStart.PlusRequired
        else -> null
    }

private const val CALL_TAKEN_OVER = "CALL_TAKEN_OVER"

private const val CONVERSATION_ENDED = "CONVERSATION_ENDED"

class ConversationStore(
    private val api: ConversationApi,
    private val cache: AppCache,
    val writingWaits: WritingWaits,
) {
    fun page(source: CallPreparation) =
        cache.resource(Audience.SignedIn, setOf(DataDomain.UserSubscription)) { session -> api.page(session, source) }

    private val conversations =
        cache.keyed<UUID, LanguageConversation>(
            Audience.SignedIn,
            setOf(DataDomain.UserProgress, DataDomain.UserSubscription),
        ) { session, id ->
            api.conversation(session, id)
        }

    private val checkpointCalls =
        cache.keyed<UUID, LanguageCheckpointCall>(Audience.SignedIn, setOf(DataDomain.UserProgress)) { session, blockId ->
            api.checkpointCall(session, blockId)
        }

    fun conversation(id: UUID) = conversations[id]

    fun checkpointCall(blockId: UUID) = checkpointCalls[blockId]

    suspend fun prepare(input: CallPreparation): CallStart =
        when (
            val response =
                cache.request(
                    explained = { it.refusedStart() != null || it.code in CHANGED },
                ) { session -> api.prepare(session, input) }
        ) {
            is MutationResult.Done -> {
                when (val written = response.value) {
                    is Written.Ready -> CallStart.Prepared
                    is Written.Writing -> CallStart.Writing(written.generationId)
                }
            }

            is MutationResult.Failed -> {
                refusal(response)
            }

            MutationResult.Obsolete -> {
                CallStart.Failed
            }
        }

    suspend fun start(request: CallRequest): CallStart =
        when (
            val response =
                cache.request(
                    explained = { it.refusedStart() != null || it.code in CHANGED || it.error == ApiError.NotFound },
                ) { session -> api.start(session, request) }
        ) {
            is MutationResult.Done -> {
                when (val written = response.value) {
                    is Written.Ready -> CallStart.Started(written.value)
                    is Written.Writing -> CallStart.Changed
                }
            }

            is MutationResult.Failed -> {
                refusal(response)
            }

            MutationResult.Obsolete -> {
                CallStart.Failed
            }
        }

    private fun refusal(response: MutationResult.Failed): CallStart =
        when (val refused = response.refusedStart()) {
            CallStart.PlusRequired -> refused.also { cache.invalidate(setOf(DataDomain.UserSubscription)) }
            null -> if (response.code in CHANGED || response.error == ApiError.NotFound) CallStart.Changed else CallStart.Failed
            else -> refused
        }

    /** The call's result replaces the conversation read, so coming back to it shows the result without a request. */
    suspend fun complete(
        id: UUID,
        input: LanguageConversationCompletionInput,
    ): CallCompletion {
        val completed =
            cache.mutate(
                invalidating = setOf(DataDomain.UserProgress, DataDomain.Allowance),
                replacing = { listOf(conversation(id).replacing(it.recode<CompletedLanguageConversation, LanguageConversation>())) },
                explained = { it.code == CALL_TAKEN_OVER || it.code == CONVERSATION_ENDED },
            ) { session -> api.complete(session, id, input) }
        return when (completed) {
            is MutationResult.Done -> CallCompletion.Completed(completed.value)
            is MutationResult.Failed if completed.code == CALL_TAKEN_OVER -> CallCompletion.TakenOver
            is MutationResult.Failed if completed.code == CONVERSATION_ENDED -> CallCompletion.Ended
            else -> CallCompletion.Failed
        }
    }
}
