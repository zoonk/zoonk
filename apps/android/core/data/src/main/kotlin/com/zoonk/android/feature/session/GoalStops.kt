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
import com.zoonk.android.feature.challenge.CHALLENGE_QUESTIONS_NEEDED
import com.zoonk.android.feature.essay.LiveEssayApi
import com.zoonk.android.feature.essay.startRoute
import com.zoonk.android.feature.home.LearnStore
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.toNotWritten
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.StopWritingAnswer
import com.zoonk.api.apis.GoalPathApi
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

/** A stop as a request names it. */
@Immutable
data class StopRef(
    val goalId: UUID,
    val key: String,
)

fun PathStop.ref(goalId: UUID) = StopRef(goalId, key)

/** Where a finished task goes on when Up next isn't its last screen: the goal's next stop, or Learn with nothing next yet. */
fun afterTask(
    goalId: UUID?,
    next: GoalNextView?,
): AppRoute =
    if (goalId != null && next?.next != null) {
        AppRoute.Session(goalId = goalId.toString())
    } else {
        AppRoute.Learn
    }

/** The writes a tap on a goal's stops makes. Starting a stop, and asking for what's next, can start AI work. */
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
    ) = perform { api.clients(session).goalPath.getGoalNext(goalId, timeZone) }

    override suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopStartInput,
    ) = perform { api.clients(session).goalPath.startGoalStop(goalId, body, GoalPathApi.ViewStartGoalStop.OPENING) }

    override suspend fun deferMock(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalMockDeferralInput,
    ) = perform { api.clients(session).goalPath.deferGoalMock(goalId, body) }

    override suspend fun skip(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopSkipInput,
    ) = perform { api.clients(session).goalPath.skipGoalStop(goalId, body) }

    override suspend fun prepare(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ) = perform { api.clients(session).goalPath.prepareGoalNext(goalId, GoalNextPreparationInput(timeZone)) }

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

/** What comes next in a goal outside Learn, and the taps its stops take. An answer's `next` shows on Learn at once. */
class GoalStopStore(
    private val api: GoalStopApi,
    private val cache: AppCache,
    private val learn: LearnStore,
    private val timeZone: () -> String,
) {
    val next: KeyedResources<UUID, GoalNextView> =
        cache.keyed(Audience.SignedIn, LearnStore.DOMAINS) { session, goalId ->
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
        // A run that wrote too little leaves nothing to start with, so the same press asks for another, as on main.
        val tooLittle = { failed: MutationResult.Failed -> afterWriting && failed.code == CHALLENGE_QUESTIONS_NEEDED }
        val result =
            cache.request(invalidating = STARTING, explained = tooLittle) { session ->
                refusals -= stop.goalId to stop.key
                try {
                    val body = GoalStopStartInput(stopKey = stop.key, timeZone = timeZone(), afterWriting = afterWriting.takeIf { it })
                    // An API older than `view` answers `started`.
                    when (val answer = api.start(session, stop.goalId, body)) {
                        is GoalStopStart.GoalStopOpenedValue -> opened(session, answer.value.opening)
                        is GoalStopStart.GoalStopStartedValue -> opened(session, answer.value.opening)
                        is GoalStopStart.GoalStopChangedValue -> StopStart.Changed(answer.value.next.toView())
                        is GoalStopStart.GoalStopStartUnknownValue -> StopStart.Open(AppRoute.Learn)
                    }
                } catch (e: StopWritingAnswer) {
                    StopStart.Open(stop.upNext(writing = e.writing.kind.value, generationId = e.writing.generationId))
                } catch (e: ApiException) {
                    StopStart.Open(refused(stop, e) ?: throw e)
                }
            }
        if (result is MutationResult.Failed && tooLittle(result)) return start(stop)
        ((result as? MutationResult.Done)?.value as? StopStart.Changed)?.let { show(stop.goalId, it.next) }
        return result
    }

    /**
     * A block a buddy answer links, as main's session finds it: the goal's stop that holds it, started.
     * Null once no stop holds it, so the link has closed.
     */
    suspend fun startBlock(
        goalId: UUID,
        blockId: UUID,
    ): MutationResult<AppRoute?> {
        val read = next[goalId]
        read.refresh()
        val stop =
            read.state.value.value
                ?.rows
                ?.firstOrNull { it.blockId == blockId } ?: return MutationResult.Done(null)
        return when (val started = start(stop.ref(goalId))) {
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
                            GoalMockDeferralInput(stopKey = stop.key, day = day, timeZone = timeZone()),
                        ).toView()
                }
            (result as? MutationResult.Done)?.let { show(stop.goalId, it.value) }
            result
        }

    /** With [topic], everything left on the stop's topic leaves the plan, as known. */
    suspend fun skip(
        stop: StopRef,
        topic: Boolean = false,
    ): MutationResult<StopSkip> =
        cache.save {
            val scope = if (topic) GoalStopSkipInput.Scope.TOPIC else null
            val result =
                cache.mutate(invalidating = SKIPPING) { session ->
                    when (
                        val answer =
                            api.skip(
                                session,
                                stop.goalId,
                                GoalStopSkipInput(stopKey = stop.key, scope = scope, timeZone = timeZone()),
                            )
                    ) {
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

    /** Hands a finished block's story to Up next, which tells it once. It's never saved: after a restart, what's next shows alone. */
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
        learn.showNext(goalId, came)
    }

    private suspend fun opened(
        session: AuthenticatedSession,
        opening: StudyBlockOpening,
    ): StopStart =
        StopStart.Open(
            when (opening) {
                is StudyBlockOpening.StudyBlockOpeningEssayValue -> api.startWriting(session, opening.value.blockId)
                else -> opening.route() ?: AppRoute.Learn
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
