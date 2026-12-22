package com.zoonk.android.feature.livecall

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.received
import com.zoonk.api.models.LanguageConversationObjectiveCheck
import com.zoonk.api.models.LanguageConversationObjectiveCheckInput
import com.zoonk.api.models.LanguageConversationSetup
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LiveCallSdpInput
import com.zoonk.api.models.LiveCallSdpResponse
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.time.Instant
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException

/** What a call asks the server. */
interface LiveCallClient {
    /** Reserves the call, refused while the learner is in another one. */
    suspend fun connect(): CallReservation

    /**
     * The server's answer to [offer], which says which model took the call; it creates the session with
     * its own instructions and voice, and one that continues the call carries on from [turns], the call so far.
     */
    suspend fun redeem(
        connectionId: UUID,
        offer: String,
        turns: List<LanguageConversationTurn>,
    ): LiveCallSdpResponse

    /** Tells the server the learner left the call. Best effort: one it didn't hear about settles at the next call or its deadline. */
    suspend fun end(connectionId: UUID)

    /** Detects a mutual goodbye and, in speaking mocks, checks the parts covered so far. */
    suspend fun checkObjectives(
        connectionId: UUID,
        turns: List<LanguageConversationTurn>,
    ): LanguageConversationObjectiveCheck?
}

/** Mirrors main's `readConnectionRefusal`. A [Limit] is always [Limit.Reached] with a period. */
sealed interface CallReservation {
    data class Ready(
        val setup: LanguageConversationSetup,
    ) : CallReservation

    data class Limited(
        val limit: Limit.Reached,
    ) : CallReservation

    data object CallInProgress : CallReservation

    data object CallsPaused : CallReservation

    data object Ended : CallReservation

    data object PlusRequired : CallReservation

    data object PreviousConnectionClosing : CallReservation

    data object Failed : CallReservation

    companion object {
        /** [receivedAt]: when this device received the refusal ([Limit.Reached.received]). */
        fun refused(
            code: String?,
            details: JsonElement?,
            receivedAt: Instant = Instant.now(),
        ): CallReservation {
            val period = details.field("period")
            return when (code) {
                "CALLS_PAUSED" -> {
                    CallsPaused
                }

                "CALL_IN_PROGRESS" -> {
                    CallInProgress
                }

                "PREVIOUS_CONNECTION_CLOSING" -> {
                    PreviousConnectionClosing
                }

                "PLUS_REQUIRED" -> {
                    PlusRequired
                }

                "CONVERSATION_ENDED" -> {
                    Ended
                }

                "CONVERSATION_LIMIT_REACHED" -> {
                    val limitPeriod = LimitPeriod.entries.firstOrNull { it.name.equals(period, ignoreCase = true) }
                    val tier = LimitTier.entries.firstOrNull { it.name.equals(details.field("tier"), ignoreCase = true) }
                    val availableAt = details.field("availableAt")?.let { runCatching { Instant.parse(it) }.getOrNull() }
                    if (limitPeriod != null &&
                        tier != null
                    ) {
                        Limited(Limit.Reached(tier, limitPeriod, availableAt).received(receivedAt))
                    } else {
                        Failed
                    }
                }

                "CONNECTION_LIMIT_REACHED" -> {
                    if (period == "conversation") Ended else Limited(Limit.Reached(LimitTier.Plus, LimitPeriod.Day))
                }

                "SIGN_UP_REQUIRED" -> {
                    Limited(Limit.Reached(LimitTier.Guest, LimitPeriod.Total))
                }

                else -> {
                    Failed
                }
            }
        }

        private fun JsonElement?.field(name: String) = ((this as? JsonObject)?.get(name) as? JsonPrimitive)?.contentOrNull
    }
}

/**
 * The call's requests for [conversationId]. Each runs under the current session through the cache,
 * except ending it, which is cleanup: it goes out under the learner who reserved the call, even if
 * the session changed since, so the server stops the call's time.
 */
class LiveConversationCalls(
    private val conversationId: UUID,
    private val api: ApiClients,
    private val cache: AppCache,
) : LiveCallClient {
    private var owner: AuthenticatedSession? = null

    override suspend fun connect(): CallReservation {
        var reserved: LanguageConversationSetup? = null
        // The call holds the plan's call time from its reservation.
        val reservation =
            cache.request(
                invalidating = setOf(DataDomain.Allowance),
                explained = { CallReservation.refused(it.code, it.details) != CallReservation.Failed },
            ) { session ->
                owner = session
                perform { api.clients(session).language.connectConversationCall(conversationId) }.also { reserved = it }
            }
        return when (reservation) {
            is MutationResult.Done -> {
                CallReservation.Ready(reservation.value)
            }

            is MutationResult.Failed -> {
                CallReservation.refused(reservation.code, reservation.details)
            }

            // Another learner signed in meanwhile: a reservation already made is ended under the one who made it.
            MutationResult.Obsolete -> {
                reserved?.let { end(it.connectionId) }
                CallReservation.Failed
            }
        }
    }

    override suspend fun redeem(
        connectionId: UUID,
        offer: String,
        turns: List<LanguageConversationTurn>,
    ): LiveCallSdpResponse {
        val input = LiveCallSdpInput(sdp = offer, turns = turns.takeIf { it.isNotEmpty() })
        val answer =
            cache.request { session ->
                perform { api.clients(session).language.answerConversationCall(conversationId, connectionId, input) }
            }
        return (answer as? MutationResult.Done)?.value ?: throw IllegalStateException("The call's answer didn't come")
    }

    override suspend fun end(connectionId: UUID) {
        val session = owner ?: return
        try {
            perform { api.clients(session).language.endConversationCall(conversationId, connectionId) }
            cache.invalidate(setOf(DataDomain.Allowance))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            return
        }
    }

    override suspend fun checkObjectives(
        connectionId: UUID,
        turns: List<LanguageConversationTurn>,
    ): LanguageConversationObjectiveCheck? {
        val check =
            cache.request(shows = null) { session ->
                perform {
                    api.clients(session).language.checkLanguageConversationObjectives(
                        conversationId,
                        LanguageConversationObjectiveCheckInput(connectionId = connectionId, turns = turns),
                    )
                }
            }
        return (check as? MutationResult.Done)?.value
    }
}
