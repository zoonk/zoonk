package com.zoonk.android.feature.session

import androidx.compose.runtime.Immutable
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.feature.essay.LiveEssayApi
import com.zoonk.android.feature.essay.startRoute
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.toNotWritten
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.StopWritingAnswer
import com.zoonk.api.models.GoalMockDeferralInput
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalNextPreparationInput
import com.zoonk.api.models.GoalStopSkip
import com.zoonk.api.models.GoalStopSkipInput
import com.zoonk.api.models.GoalStopStart
import com.zoonk.api.models.GoalStopStartInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockOpening
import com.zoonk.api.models.StudyCompletionStory
import java.util.UUID

/** A stop as a request names it: with the set the screen read it in. */
@Immutable
data class StopRef(
    val goalId: UUID,
    val setId: UUID,
    val key: String,
)

fun GoalNextView.ref(
    goalId: UUID,
    stop: SetStop,
) = StopRef(goalId, stop.turnId ?: (this as GoalNextView.OnSet).set.id, stop.key)

/** A set's closing stop asks about its lessons, so it opens once they're over, and the Review after the day's first lesson. */
fun GoalNextView.canStart(stop: SetStop): Boolean =
    when {
        stop.isOver || stop.status == StopStatus.Later -> false
        stop.status == StopStatus.Active || stop.kind !in CLOSING_KINDS -> true
        else -> this is GoalNextView.OnSet && set.stops.none { it.kind == StopKind.Lesson && !it.isOver }
    }

private val CLOSING_KINDS = setOf(StopKind.Practice, StopKind.Trickster, StopKind.Call)

/** Where a finished task goes on when Up next isn't its last screen: the goal's next stop, or Today with nothing next yet. */
fun afterTask(
    goalId: UUID?,
    next: GoalNextView?,
): AppRoute =
    if (goalId != null && next?.next != null) {
        AppRoute.Session(goalId = goalId.toString())
    } else {
        AppRoute.Today
    }

/** The writes a tap on a goal's set makes. Starting a stop, and asking for what's next, can start AI work. */
interface GoalStopApi {
    suspend fun next(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ): GoalNext

    /** Throws [StopWritingAnswer] while the stop's content is written. */
    suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopStartInput,
    ): GoalStopStart

    suspend fun deferMock(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalMockDeferralInput,
    ): GoalNext

    suspend fun skip(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopSkipInput,
    ): GoalStopSkip

    suspend fun prepare(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ): GoalNext

    /** A finished block's story, read back later. */
    suspend fun blockStory(
        session: AuthenticatedSession,
        block: CompletedStudyBlock,
        timeZone: String,
    ): StudyCompletionStory

    /** Opening a written stop is its start: its essay opens past it ([com.zoonk.android.feature.essay.startRoute]). */
    suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ): AppRoute.Essay
}

class LiveGoalStopApi(
    private val api: ApiClients,
) : GoalStopApi {
    private val essays = LiveEssayApi(api)

    override suspend fun next(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ) = perform { api.clients(session).goalSets.getGoalNext(goalId, timeZone) }

    override suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopStartInput,
    ) = perform { api.clients(session).goalSets.startGoalStop(goalId, body) }

    override suspend fun deferMock(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalMockDeferralInput,
    ) = perform { api.clients(session).goalSets.deferGoalMock(goalId, body) }

    override suspend fun skip(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopSkipInput,
    ) = perform { api.clients(session).goalSets.skipGoalStop(goalId, body) }

    override suspend fun prepare(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ) = perform { api.clients(session).goalSets.prepareGoalNext(goalId, GoalNextPreparationInput(timeZone)) }

    override suspend fun blockStory(
        session: AuthenticatedSession,
        block: CompletedStudyBlock,
        timeZone: String,
    ) = perform { api.clients(session).studySessions.getStudyBlockStory(block.sessionId, block.blockId, timeZone) }

    override suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ) = essays.startRoute(session, blockId)
}

data class CompletedStudyBlock(
    val sessionId: UUID,
    val blockId: UUID,
)

sealed interface StopStart {
    /** The stop's screen, or the one that shows what it waits for or why it can't start. */
    data class Open(
        val route: AppRoute,
    ) : StopStart

    /** The stop the learner saw is gone: the screen draws [next] in its place. */
    data class Changed(
        val next: GoalNextView?,
    ) : StopStart
}

@Immutable
data class StopSkip(
    /** False when the stop was already gone. */
    val skipped: Boolean,
    val next: GoalNextView?,
    /** What skipping the set's last stop finished. */
    val story: StudyCompletionStory?,
)

/** What comes next in a goal outside Today, and the taps its stops take. An answer's `next` shows on Today at once. */
class GoalStopStore(
    private val api: GoalStopApi,
    private val cache: AppCache,
    private val today: TodayStore,
    private val timeZone: () -> String,
) {
    val next: KeyedResources<UUID, GoalNextView> =
        cache.keyed(Audience.SignedIn, TodayStore.DOMAINS) { session, goalId ->
            session?.let { api.next(it, goalId, timeZone()).toView() }
        }

    val blockStories: KeyedResources<CompletedStudyBlock, StudyCompletionStory> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.UserProgress, DataDomain.UserSession)) { session, block ->
            session?.let { api.blockStory(it, block, timeZone()) }
        }

    private val refusals = mutableMapOf<Pair<UUID, String>, LessonWriting>()
    private var told: Pair<AuthenticatedSession?, StudyCompletionStory>? = null

    /** Why the last start of this stop's lesson was refused, for Up next to say. */
    fun refusal(
        goalId: UUID,
        stopKey: String,
    ): LessonWriting? = refusals[goalId to stopKey]

    /** [afterWriting] once the run an earlier start waited for has ended, whether or not it wrote everything. */
    suspend fun start(
        stop: StopRef,
        afterWriting: Boolean = false,
    ): MutationResult<StopStart> {
        val result =
            cache.request(invalidating = STARTING) { session ->
                refusals -= stop.goalId to stop.key
                try {
                    val body = GoalStopStartInput(stop.setId, stop.key, timeZone(), afterWriting.takeIf { it })
                    when (val answer = api.start(session, stop.goalId, body)) {
                        is GoalStopStart.GoalStopStartedValue -> opened(session, answer.value.opening)
                        is GoalStopStart.GoalStopChangedValue -> StopStart.Changed(answer.value.next.toView())
                        is GoalStopStart.GoalStopStartUnknownValue -> StopStart.Open(AppRoute.Today)
                    }
                } catch (e: StopWritingAnswer) {
                    StopStart.Open(stop.upNext(writing = e.writing.kind.value, generationId = e.writing.generationId))
                } catch (e: ApiException) {
                    StopStart.Open(refused(stop, e) ?: throw e)
                }
            }
        ((result as? MutationResult.Done)?.value as? StopStart.Changed)?.let { show(stop.goalId, it.next) }
        return result
    }

    /**
     * A block a buddy answer links, as main's session finds it: the stop of the goal's open set that holds it, started.
     * Null once no stop holds it, so the link has closed.
     */
    suspend fun startBlock(
        goalId: UUID,
        blockId: UUID,
    ): MutationResult<AppRoute?> {
        val read = next[goalId]
        read.refresh()
        val set = read.state.value.value ?: return MutationResult.Done(null)
        val stop = set.rows.firstOrNull { it.blockId == blockId } ?: return MutationResult.Done(null)
        return when (val started = start(set.ref(goalId, stop))) {
            is MutationResult.Done -> MutationResult.Done((started.value as? StopStart.Open)?.route)
            is MutationResult.Failed -> started
            MutationResult.Obsolete -> MutationResult.Obsolete
        }
    }

    suspend fun deferMock(
        stop: StopRef,
        day: Long?,
    ): MutationResult<GoalNextView?> =
        cache.save {
            val result =
                cache.mutate(invalidating = SKIPPING) { session ->
                    api
                        .deferMock(
                            session,
                            stop.goalId,
                            GoalMockDeferralInput(day = day, setId = stop.setId, timeZone = timeZone()),
                        ).toView()
                }
            (result as? MutationResult.Done)?.let { show(stop.goalId, it.value) }
            result
        }

    suspend fun skip(stop: StopRef): MutationResult<StopSkip> =
        cache.save {
            val result =
                cache.mutate(invalidating = SKIPPING) { session ->
                    when (val answer = api.skip(session, stop.goalId, GoalStopSkipInput(stop.setId, stop.key, timeZone()))) {
                        is GoalStopSkip.GoalStopSkippedValue -> StopSkip(true, answer.value.next.toView(), answer.value.story)
                        is GoalStopSkip.GoalStopChangedValue -> StopSkip(false, answer.value.next.toView(), null)
                        is GoalStopSkip.GoalStopSkipUnknownValue -> StopSkip(false, null, null)
                    }
                }
            (result as? MutationResult.Done)?.let { show(stop.goalId, it.value.next) }
            result
        }

    /** Asks for what's next to be prepared, when nobody is writing it. */
    suspend fun prepare(goalId: UUID): MutationResult<GoalNextView?> {
        val result = cache.request(invalidating = STARTING) { api.prepare(it, goalId, timeZone()).toView() }
        (result as? MutationResult.Done)?.let { show(goalId, it.value) }
        return result
    }

    /** Hands a finished set's story to Up next, which tells it once. It's never saved: after a restart, what's next shows alone. */
    fun tell(
        goalId: UUID,
        story: StudyCompletionStory,
    ): AppRoute {
        told = cache.session.current to story
        return AppRoute.Session(goalId = goalId.toString(), storyId = story.completionId.toString())
    }

    /** Where a finished task with no story screens of its own goes on: the story its result told, then what's next. */
    fun after(completion: StudyBlockCompletion): AppRoute {
        val goalId = completion.goalId
        val story = completion.story?.takeIf { it.beats.isNotEmpty() }
        return if (goalId != null && story != null) tell(goalId, story) else afterTask(goalId, completion.goalNext?.toView())
    }

    fun story(id: String): StudyCompletionStory? =
        told?.takeIf { (owner, story) -> owner == cache.session.current && story.completionId.toString() == id }?.second

    private fun show(
        goalId: UUID,
        came: GoalNextView?,
    ) {
        if (came == null) return
        next[goalId].update { came }
        today.showNext(goalId, came)
    }

    private suspend fun opened(
        session: AuthenticatedSession,
        opening: StudyBlockOpening,
    ): StopStart =
        StopStart.Open(
            when (opening) {
                is StudyBlockOpening.StudyBlockOpeningEssayValue -> api.startWriting(session, opening.value.blockId)
                else -> opening.route() ?: AppRoute.Today
            },
        )

    private fun refused(
        stop: StopRef,
        error: ApiException,
    ): AppRoute? =
        when (error.code) {
            "PLUS_REQUIRED" -> {
                AppRoute.Subscription
            }

            "EXAM_CHOICE_REQUIRED" -> {
                AppRoute.MockChooser
            }

            else -> {
                val refusal = error.toNotWritten()?.takeUnless { it == LessonWriting.Refused(LessonRefusal.NotFound) } ?: return null
                refusals[stop.goalId to stop.key] = refusal
                stop.upNext()
            }
        }

    private companion object {
        /** Starting opens the set and saves the block; progress changes only as work finishes. */
        val STARTING = setOf(DataDomain.Goals, DataDomain.UserSession)
        val SKIPPING = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
    }
}

private fun StopRef.upNext(
    writing: String? = null,
    generationId: String? = null,
) = AppRoute.Session(goalId = goalId.toString(), stopKey = key, writing = writing, generationId = generationId)
