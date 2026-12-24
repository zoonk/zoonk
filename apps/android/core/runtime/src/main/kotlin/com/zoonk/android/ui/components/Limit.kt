package com.zoonk.android.ui.components

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.MutationResult
import com.zoonk.api.models.StudyNextHold
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.time.Instant
import kotlin.time.toJavaInstant

enum class LimitTier { Guest, Free, Plus }

/** [Rolling30Days] counts the last 30 days: each use comes back 30 days after it was made. */
enum class LimitPeriod { Day, Rolling30Days, Total }

enum class LimitSubject { Help, Messages, Explanations, Lessons, MapLessons, MindMaps, Outlines, Calls, Uploads, Questions, Runs }

/** Where a limit's notice leads, which is each app's own pages. */
interface LimitNavigator {
    fun openSignIn()

    fun openSubscription()
}

sealed interface Limit {
    /** A short break of [retryAfterSeconds], over at [until]: the wait counted from when this device received it. */
    data class SlowDown(
        val retryAfterSeconds: Int,
        val until: Instant,
    ) : Limit

    /**
     * Help without a `period` was the day's; [availableAt] is when the next one opens, where the API says. [liftedByPlus] is
     * false for a ceiling every learner shares, such as the day's code runs, which subscribing doesn't raise.
     */
    data class Reached(
        val tier: LimitTier,
        val period: LimitPeriod? = null,
        val availableAt: Instant? = null,
        val liftedByPlus: Boolean = true,
    ) : Limit

    data object SignUpRequired : Limit

    companion object {
        /**
         * The API's refusal (`SLOW_DOWN`, `USAGE_LIMIT_REACHED`, `SIGN_UP_REQUIRED`) as received at [receivedAt]
         * ([Reached.received]), or null for any other error.
         */
        fun of(
            error: ApiException,
            receivedAt: Instant = Instant.now(),
        ): Limit? = of(error.code, error.status, error.details, receivedAt)

        fun of(
            failed: MutationResult.Failed,
            receivedAt: Instant = Instant.now(),
        ): Limit? = of(failed.code, failed.status, failed.details, receivedAt)

        private fun of(
            code: String?,
            status: Int?,
            details: JsonElement?,
            receivedAt: Instant,
        ): Limit? =
            when (code) {
                "SIGN_UP_REQUIRED" -> {
                    SignUpRequired
                }

                "SLOW_DOWN" -> {
                    // Any whole number the API sends is a wait, held to what an Int counts.
                    val seconds =
                        details
                            ?.field("retryAfterSeconds")
                            ?.jsonPrimitive
                            ?.longOrNull
                            ?.coerceIn(0, Int.MAX_VALUE.toLong())
                            ?.toInt() ?: DEFAULT_RETRY_SECONDS
                    SlowDown(seconds, receivedAt.plusSeconds(seconds.toLong()))
                }

                "USAGE_LIMIT_REACHED" -> {
                    val limit = details?.field("limit")
                    val tier =
                        limit
                            ?.field("tier")
                            ?.jsonPrimitive
                            ?.content
                            ?.let { LimitTier.entries.named(it) }
                    val period =
                        limit
                            ?.field("period")
                            ?.jsonPrimitive
                            ?.content
                            ?.let { LimitPeriod.entries.named(it) }
                    val availableAt =
                        limit
                            ?.field("availableAt")
                            ?.jsonPrimitive
                            ?.contentOrNull
                            ?.let { runCatching { Instant.parse(it) }.getOrNull() }
                    val resource = limit?.field("resource")?.jsonPrimitive?.contentOrNull
                    // Like main's readRefusedLimit, the status says whose cap it was when the details don't.
                    Reached(tier ?: tierOf(status), period, availableAt, liftedByPlus = resource != CODE_RUN).received(receivedAt)
                }

                else -> {
                    null
                }
            }
    }
}

/**
 * As this device received it (main's `receivedAt`): a day already past on arrival comes from a clock that
 * disagrees with the server's, so the refusal keeps no day and its gate stands until the next try.
 */
fun Limit.Reached.received(now: Instant = Instant.now()): Limit.Reached =
    if (availableAt?.isAfter(now) == false) copy(availableAt = null) else this

/** The lesson-start cap the API says holds the day's selected next stop. */
fun StudyNextHold.reached(): Limit.Reached =
    Limit
        .Reached(
            tier = LimitTier.entries.named(limit.tier.value) ?: LimitTier.Free,
            period = LimitPeriod.entries.named(limit.period.value),
            availableAt = limit.availableAt?.toJavaInstant(),
        ).received()

private const val DEFAULT_RETRY_SECONDS = 60

/** The day's code runs: one ceiling for every signed-in learner, free or Plus, that only a script reaches. */
private const val CODE_RUN = "codeRun"

private fun tierOf(status: Int?): LimitTier =
    when (status) {
        403 -> LimitTier.Guest
        402 -> LimitTier.Free
        else -> LimitTier.Plus
    }

private fun JsonElement.field(name: String) = (this as? JsonObject)?.get(name)

private fun <E : Enum<E>> List<E>.named(value: String): E? = firstOrNull { it.name.equals(value, ignoreCase = true) }
