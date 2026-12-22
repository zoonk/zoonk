package com.zoonk.android.feature.today

import androidx.compose.runtime.Immutable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.value
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.toDayMission
import com.zoonk.android.feature.session.toView
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.GoalMission
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.MemoryInsight
import com.zoonk.api.models.MistakeListAvailability
import com.zoonk.api.models.StudyWeek
import com.zoonk.api.models.Today
import com.zoonk.api.models.TodayUploadRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.TimeZone
import kotlinx.datetime.atStartOfDayIn
import kotlinx.datetime.plus
import kotlinx.serialization.Contextual
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

/** What `GET /today` says, its "no" answers included. */
sealed interface TodayRead {
    @Immutable
    data class Day(
        val today: Today,
        val next: GoalNextView,
        val missions: List<DayMission>,
        val week: StudyWeek,
    ) : TodayRead

    data object NoGoal : TodayRead

    /** The plan is still being built after onboarding. */
    data class Preparing(
        val goalId: UUID,
        val displayName: String,
    ) : TodayRead

    /** Paused, finished or archived. */
    data object GoalNotActive : TodayRead
}

/** The goal's open mistakes by when they can be practiced, and every mistake it has had, fixed ones included. */
data class GoalMistakes(
    val availability: MistakeListAvailability,
    val total: Long,
)

interface TodayApi {
    /** The day in the device's [timeZone], which the goal follows. */
    suspend fun today(
        session: AuthenticatedSession,
        timeZone: String,
    ): Today

    /** Whether Today's day for [goalId] changed since [since], cheaply, so a poll reads the day again only then. */
    suspend fun todayChanged(
        session: AuthenticatedSession,
        goalId: UUID,
        since: Instant,
    ): Boolean

    suspend fun lessonReadiness(
        session: AuthenticatedSession,
        lessonId: UUID,
    ): LessonReadiness

    suspend fun mistakes(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalMistakes

    /** A language goal's level and its exam-style speaking. */
    suspend fun language(
        session: AuthenticatedSession,
        goalId: UUID,
    ): LanguageToday

    /** Throws `GOAL_LIMIT_REACHED` when the learner's plan follows no more goals. */
    suspend fun resume(
        session: AuthenticatedSession,
        goalId: UUID,
    )

    /** Acknowledges a tip. */
    suspend fun answerInsight(
        session: AuthenticatedSession,
        insightId: UUID,
    ): MemoryInsight
}

class TodayStore(
    private val api: TodayApi,
    private val cache: AppCache,
    scope: CoroutineScope,
    private val timeZone: () -> String,
    private val now: () -> Long = System::currentTimeMillis,
) {
    val today: Resource<TodayRead> =
        cache.resource(Audience.SignedIn, DOMAINS) { session ->
            session?.let { readToday(it) }
        }

    private var readAt: Instant? = null
    private var reads = 0
    private var polledReads = 0

    private suspend fun readToday(session: AuthenticatedSession): TodayRead {
        val startedAt = Instant.fromEpochMilliseconds(now()) - PlanStore.CLOCK_MARGIN
        return read(api, session, timeZone()).also {
            readAt = startedAt
            reads++
        }
    }

    val mistakes =
        cache.keyed<UUID, GoalMistakes>(Audience.SignedIn, setOf(DataDomain.UserProgress)) { session, goalId ->
            session?.let { api.mistakes(it, goalId) }
        }

    val language =
        cache.keyed<UUID, LanguageToday>(Audience.SignedIn, LANGUAGE_DOMAINS) { session, goalId ->
            session?.let { api.language(it, goalId) }
        }

    /**
     * While lessons are outlined: asks whether the day changed since it was read, and reads it again
     * only then, since the server plans again on every read. Any other read, a write's invalidation
     * included, reads the day in full. True when the day was read again since the last poll, by this
     * poll or by anything else.
     */
    suspend fun refreshIfChanged(): Boolean {
        val shown = today.state.value.value as? TodayRead.Day
        val since = readAt
        val unchanged =
            shown != null && since != null &&
                cache.request(shows = null) { api.todayChanged(it, shown.today.goal.id, since) } == MutationResult.Done(false)
        if (!unchanged) today.refresh()
        return (reads != polledReads).also { polledReads = reads }
    }

    /** Reads Today again once one of [writing]'s lessons stops being written: Today's read can't tell a writer that stopped. */
    suspend fun refreshIfLessonsMoved(writing: Set<UUID>) {
        val moved =
            writing.any { lessonId ->
                val read = cache.request(shows = null) { api.lessonReadiness(it, lessonId) }
                read is MutationResult.Done && (read.value.status != LessonReadiness.Status.GENERATING || read.value.setAside)
            }
        if (moved) today.refresh()
    }

    /** Draws what a tap's answer says comes next, until Today is read again. */
    fun showNext(
        goalId: UUID,
        next: GoalNextView,
    ) = today.update { read -> if (read is TodayRead.Day && read.today.goal.id == goalId) read.copy(next = next) else read }

    /** Whether Today shows [goalId]'s day, or no goal's day at all (nothing stale is on screen). */
    fun shows(goalId: UUID): Boolean = (today.state.value.value as? TodayRead.Day)?.let { it.today.goal.id == goalId } ?: true

    /** False when the learner's plan follows no more goals. */
    suspend fun resume(goalId: UUID): MutationResult<Boolean> =
        cache.mutate(invalidating = setOf(DataDomain.Goals, DataDomain.UserSession)) { session ->
            try {
                api.resume(session, goalId)
                true
            } catch (e: ApiException) {
                if (e.code == "GOAL_LIMIT_REACHED") false else throw e
            }
        }

    suspend fun answerInsight(insight: MemoryInsight): MutationResult<MemoryInsight> =
        cache.mutate(invalidating = setOf(DataDomain.Memory, DataDomain.Goals, DataDomain.UserSession)) {
            api.answerInsight(it, insight.id)
        }

    init {
        // A new day brings its missions and its Review without a write.
        scope.launch {
            today.state
                .map { state ->
                    val day = state.value as? TodayRead.Day ?: return@map null
                    day.today.dayEndsAt
                        ?: day.week.today
                            .plus(1, DateTimeUnit.DAY)
                            .atStartOfDayIn(TimeZone.of(timeZone()))
                            .toEpochMilliseconds()
                }.distinctUntilChanged()
                .collectLatest { midnight ->
                    midnight ?: return@collectLatest
                    delay((midnight - now()).milliseconds + 1.seconds)
                    today.invalidate()
                }
        }
    }

    companion object {
        /** What Today is built from: the goal and plan, the buddy's insights, progress, the open set and the tier. */
        val DOMAINS =
            setOf(
                DataDomain.Goals,
                DataDomain.LearningProfile,
                DataDomain.Memory,
                DataDomain.UserProgress,
                DataDomain.UserSession,
                DataDomain.UserSubscription,
            )

        /** The level moves with progress; the tier marks speaking Plus. */
        private val LANGUAGE_DOMAINS =
            setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSubscription)
    }
}

suspend fun read(
    api: TodayApi,
    session: AuthenticatedSession,
    timeZone: String,
): TodayRead =
    try {
        api.today(session, timeZone).toRead()
    } catch (e: ApiException) {
        when (e.code) {
            "NO_ACTIVE_GOAL" -> {
                TodayRead.NoGoal
            }

            "GOAL_NOT_ACTIVE" -> {
                TodayRead.GoalNotActive
            }

            "PLAN_NOT_READY" -> {
                e.details
                    .decode<PreparingDetails>()
                    ?.goal
                    ?.let { TodayRead.Preparing(it.id, it.displayName) } ?: throw e
            }

            else -> {
                throw e
            }
        }
    }

fun Today.toRead(): TodayRead.Day =
    TodayRead.Day(
        // A stage of the exam or a reason to ask for a file newer than the build has no words here.
        today =
            copy(
                exam = exam?.takeIf { it.stage != ExamMoment.Stage.UNKNOWN_DEFAULT_OPEN_API },
                uploadRequest = uploadRequest?.takeIf { it.reason != TodayUploadRequest.Reason.UNKNOWN_DEFAULT_OPEN_API },
            ),
        next = next.toView() ?: throw ApiException(ApiError.UpdateNeeded),
        missions = missions.mapNotNull(GoalMission::toDayMission),
        week = week,
    )

private inline fun <reified T> JsonElement?.decode(): T? =
    (this as? JsonObject)?.let {
        try {
            ApiJson.decodeFromJsonElement<T>(it)
        } catch (e: IllegalArgumentException) {
            null
        }
    }

@Serializable
private data class PreparingDetails(
    val goal: PreparingGoal? = null,
)

@Serializable
private data class PreparingGoal(
    @Contextual val id: UUID,
    val displayName: String,
)
