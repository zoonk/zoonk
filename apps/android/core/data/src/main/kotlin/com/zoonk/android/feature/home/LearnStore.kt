package com.zoonk.android.feature.home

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
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StudyBlock
import com.zoonk.android.feature.session.toDayMission
import com.zoonk.android.feature.session.toNextLevel
import com.zoonk.android.feature.session.toPathStop
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.GoalMission
import com.zoonk.api.models.GoalStages
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.Learn
import com.zoonk.api.models.LearnCover
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.MistakeListAvailability
import com.zoonk.api.models.PickedStage
import com.zoonk.api.models.Practice
import com.zoonk.api.models.ResearchUploadRequest
import com.zoonk.api.models.StudyWeek
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.TimeZoneContext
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

/** What `GET /learn` says, its "no" answers included. */
sealed interface LearnRead {
    @Immutable
    data class Day(
        val learn: Learn,
        val next: GoalNextView,
        val missions: List<DayMission>,
        val week: StudyWeek,
    ) : LearnRead

    data object NoGoal : LearnRead

    /** The plan is still being built after onboarding. */
    data class Preparing(
        val goalId: UUID,
        val displayName: String,
    ) : LearnRead

    /** Paused, finished or archived. */
    data object GoalNotActive : LearnRead
}

/** The goal's open mistakes by when they can be practiced, and every mistake it has had, fixed ones included. */
data class GoalMistakes(
    val availability: MistakeListAvailability,
    val total: Long,
)

interface LearnApi {
    suspend fun practice(
        session: AuthenticatedSession,
        goalId: UUID?,
    ): Practice

    suspend fun stage(
        session: AuthenticatedSession,
        goalId: UUID,
        stageId: Long,
        timeZone: String,
    ): PickedStage

    suspend fun stages(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalStages

    /** The day in the device's [timeZone], which the goal follows. */
    suspend fun learn(
        session: AuthenticatedSession,
        timeZone: String,
    ): Learn

    /** Whether Learn's day for [goalId] changed since [since], cheaply, so a poll reads the day again only then. */
    suspend fun learnChanged(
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
}

class LearnStore(
    private val api: LearnApi,
    private val cache: AppCache,
    scope: CoroutineScope,
    private val timeZone: () -> String,
    private val now: () -> Long = System::currentTimeMillis,
) {
    val learn: Resource<LearnRead> =
        cache.resource(Audience.SignedIn, DOMAINS) { session ->
            session?.let { readLearn(it) }
        }

    val practice =
        cache.keyed<UUID?, Practice>(Audience.SignedIn, DOMAINS + DataDomain.SavedLessons + DataDomain.SavedMindMaps) { session, goalId ->
            session?.let { api.practice(it, goalId) }
        }

    val stages =
        cache.keyed<UUID, GoalStages>(Audience.SignedIn, DOMAINS) { session, goalId ->
            session?.let { api.stages(it, goalId) }
        }

    val picked =
        cache.keyed<Pair<UUID, Long>, PickedStage>(Audience.SignedIn, DOMAINS) { session, (goalId, id) ->
            session?.let { api.stage(it, goalId, id, timeZone()) }
        }

    private var readAt: Instant? = null
    private var reads = 0
    private var polledReads = 0

    private suspend fun readLearn(session: AuthenticatedSession): LearnRead {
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
        val shown = learn.state.value.value as? LearnRead.Day
        val since = readAt
        val unchanged =
            shown != null && since != null &&
                cache.request(shows = null) { api.learnChanged(it, shown.learn.goal.id, since) } == MutationResult.Done(false)
        if (!unchanged) learn.refresh()
        return (reads != polledReads).also { polledReads = reads }
    }

    /** Reads Learn again once one of [writing]'s lessons stops being written: Learn's read can't tell a writer that stopped. */
    suspend fun refreshIfLessonsMoved(writing: Set<UUID>) {
        val moved =
            writing.any { lessonId ->
                val read = cache.request(shows = null) { api.lessonReadiness(it, lessonId) }
                read is MutationResult.Done && (read.value.status != LessonReadiness.Status.GENERATING || read.value.setAside)
            }
        if (moved) learn.refresh()
    }

    /** Draws what a tap's answer says comes next, until Learn is read again. */
    fun showNext(
        goalId: UUID,
        next: GoalNextView,
    ) = learn.update { read -> if (read is LearnRead.Day && read.learn.goal.id == goalId) read.copy(next = next) else read }

    /** Whether Learn shows [goalId]'s day, or no goal's day at all (nothing stale is on screen). */
    fun shows(goalId: UUID): Boolean = (learn.state.value.value as? LearnRead.Day)?.let { it.learn.goal.id == goalId } ?: true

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

    init {
        // A new day brings its missions and its Review without a write.
        scope.launch {
            learn.state
                .map { state ->
                    val day = state.value as? LearnRead.Day ?: return@map null
                    day.learn.dayEndsAt
                        ?: day.week.today
                            .plus(1, DateTimeUnit.DAY)
                            .atStartOfDayIn(TimeZoneContext.System.get(timeZone()))
                            .toEpochMilliseconds()
                }.distinctUntilChanged()
                .collectLatest { midnight ->
                    midnight ?: return@collectLatest
                    delay((midnight - now()).milliseconds + 1.seconds)
                    learn.invalidate()
                }
        }
    }

    companion object {
        /** What Learn is built from: the goal and plan, progress, the open set and the tier. */
        val DOMAINS =
            setOf(
                DataDomain.Goals,
                DataDomain.LearningProfile,
                DataDomain.OwnPage,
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
    api: LearnApi,
    session: AuthenticatedSession,
    timeZone: String,
): LearnRead =
    try {
        api.learn(session, timeZone).toRead()
    } catch (e: ApiException) {
        when (e.code) {
            "NO_ACTIVE_GOAL" -> {
                LearnRead.NoGoal
            }

            "GOAL_NOT_ACTIVE" -> {
                LearnRead.GoalNotActive
            }

            "PLAN_NOT_READY" -> {
                e.details
                    .decode<PreparingDetails>()
                    ?.goal
                    ?.let { LearnRead.Preparing(it.id, it.displayName) } ?: throw e
            }

            else -> {
                throw e
            }
        }
    }

fun Learn.toRead(): LearnRead.Day =
    LearnRead.Day(
        // A stage of the exam or a reason to ask for a file newer than the build has no words here.
        learn =
            copy(
                exam = exam?.takeIf { it.stage != ExamMoment.Stage.UNKNOWN_DEFAULT_OPEN_API },
                uploadRequest = uploadRequest?.takeIf { it.reason != ResearchUploadRequest.Reason.UNKNOWN_DEFAULT_OPEN_API },
            ),
        next = sessionStops(),
        missions = missions.mapNotNull(GoalMission::toDayMission),
        week = week,
    )

private fun Learn.sessionStops(): GoalNextView {
    val lead = next?.toPathStop()
    if (cover == LearnCover.UNKNOWN_DEFAULT_OPEN_API || (next != null && lead == null)) throw ApiException(ApiError.UpdateNeeded)
    val optional = quiet?.stop?.toPathStop()
    finished?.let {
        return GoalNextView.Finished(
            it.offer?.toNextLevel(),
            listOfNotNull(optional) +
                it.fights.mapNotNull { fight ->
                    fight.toPathStop()
                },
        )
    }
    if (lead?.kind == StopKind.Lesson && lead.lessonId == null) return GoalNextView.Preparing(lead.writing)
    val rows = (listOfNotNull(lead) + stage?.stops.orEmpty().mapNotNull { it.toPathStop() }).distinctBy { it.key }
    return GoalNextView.Study(
        block = StudyBlock(stage?.title, rows, stage?.subject),
        nextKey = lead?.key,
        returning = optional?.takeIf { it.kind == StopKind.Lesson },
        mistakes = optional?.takeIf { it.kind == StopKind.Mistakes },
        review = null,
        reviewAfterKey = null,
        following = null,
        exam = null,
    )
}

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
