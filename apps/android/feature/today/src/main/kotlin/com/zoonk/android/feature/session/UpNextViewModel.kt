package com.zoonk.android.feature.session

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.LessonReadinessFollower
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.isStopped
import com.zoonk.android.feature.mock.MockPaperWait
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.GoalStopWriting
import com.zoonk.api.models.LessonReadiness
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import java.util.UUID

/** What a stop other than a lesson waits for, as the API names it. */
enum class StopWait(
    val kind: GenerationKind,
) {
    Questions(GenerationKind.ChallengeQuestions),
    Mock(GenerationKind.MockPaper),
    Essay(GenerationKind.WritingPrompt),
    ;

    companion object {
        fun of(writing: String?): StopWait? =
            when (writing) {
                GoalStopWriting.Kind.QUESTIONS.value -> Questions
                GoalStopWriting.Kind.MOCK.value -> Mock
                GoalStopWriting.Kind.ESSAY.value -> Essay
                else -> null
            }
    }
}

data class LessonState(
    val id: UUID,
    val status: LessonReadiness.Status,
    val setAside: Boolean,
)

/** Up next's taps and the runs it waits on, across a rotation. */
class UpNextViewModel(
    private val stops: GoalStopStore,
    private val cache: AppCache,
    private val readiness: suspend (AuthenticatedSession, UUID) -> LessonReadiness,
    private val generations: () -> GenerationSource,
    private val mockPaper: (CoroutineScope, UUID) -> MockPaperWait,
) : ViewModel() {
    constructor(app: AppContainer) : this(
        app.goalStops,
        app.cache,
        readiness = { session, lessonId -> app.lessonPlayer.api.readiness(session, lessonId.toString()) },
        generations = { LiveGenerationSource(app.api, app.sessions.current) },
        mockPaper = { scope, goalId -> app.mocks.paperWait(scope, goalId, planned = true) },
    )

    /** A tap's answer that comes back after the learner left the screen opens and says nothing. */
    internal val visit = Visit()

    /** Where a tap leads, in place of this screen. */
    val route = visit.outcome<AppRoute>()

    private val failure = visit.outcome<Unit>()

    /** A start failed on this visit. */
    val failed get() = failure.value != null

    /** The key of the stop being started. */
    var starting by mutableStateOf<String?>(null)
        private set

    /** What a tap's answer says comes next, in place of what the screen opened with. */
    var came by mutableStateOf<GoalNextView?>(null)
        private set

    private val source =
        object : GenerationSource {
            override fun events(id: String) = generations().events(id)

            override suspend fun status(id: String) = generations().status(id)
        }
    private val follower = GenerationFollower(GenerationKind.Lesson, viewModelScope, source)
    private val lessonReadiness = LessonReadinessFollower(follower)

    /** The run writing the shown stop's lesson. */
    val run: StateFlow<GenerationRun> = follower.run

    /** The shown stop's lesson as its last readiness read found it. */
    var lesson by mutableStateOf<LessonState?>(null)
        private set

    private var waitingFor: String? = null

    /** The key of the stop whose lesson was written while the learner waited on it. */
    var writtenWhileWaiting by mutableStateOf<String?>(null)
        private set

    /** The run writing the shown stop's questions or paper, until it ends; its lost updates keep it, since it may still be writing. */
    var stopRun by mutableStateOf<StateFlow<GenerationRun>?>(null)
        private set

    /** How that run ended: Start then takes what there is, and after a stop it's Try again, as on main. */
    var stopEnd by mutableStateOf<StopEnd?>(null)
        private set
    var followedStop by mutableStateOf(false)
        private set

    /** Counts the waits a start of the shown stop answered with, so each is followed afresh, even under the same run. */
    var stopAttempt by mutableStateOf(0)
        private set
    private var stopScope: CoroutineScope? = null
    private var reconnect: (() -> Unit)? = null

    private val moveFailure = visit.outcome<Unit>()
    val moveFailed get() = moveFailure.value != null
    var moving by mutableStateOf(false)
        private set

    fun deferMock(
        stop: StopRef,
        day: Long?,
    ) {
        if (moving || starting != null) return
        moving = true
        moveFailure.clear()
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val result = stops.deferMock(stop, day)) {
                is MutationResult.Done -> {
                    if (started == visit.number) show(result.value)
                }

                is MutationResult.Failed -> {
                    moveFailure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            moving = false
        }
    }

    fun start(
        stop: StopRef,
        afterWriting: Boolean = false,
    ) {
        if (moving || starting != null) return
        moveFailure.clear()
        starting = stop.key
        failure.clear()
        val started = visit.number

        viewModelScope.launch {
            when (val result = stops.start(stop, afterWriting)) {
                is MutationResult.Done -> {
                    when (val answer = result.value) {
                        is StopStart.Open -> {
                            if (afterWriting && (answer.route as? AppRoute.Session)?.writing != null) forgetStop()
                            route.send(started, answer.route)
                        }

                        is StopStart.Changed -> {
                            if (started == visit.number) show(answer.next)
                        }
                    }
                }

                is MutationResult.Failed -> {
                    failure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            starting = null
        }
    }

    /** Draws what came back, with no words; with nothing to start, Today has what there is. */
    fun show(next: GoalNextView?) {
        if (next?.next == null) route.send(visit.number, AppRoute.Today) else came = next
    }

    fun waitForLesson(stopKey: String) {
        waitingFor = stopKey
    }

    fun lessonWritten(stopKey: String) {
        if (waitingFor != stopKey) return
        waitingFor = null
        writtenWhileWaiting = stopKey
    }

    /**
     * Asks [lessonId]'s readiness now and every few seconds, following the run that writes it, [generationId]'s first: the
     * lesson can read as not started until the run a tap [asked] for takes it. It ends once the lesson is written, or nothing
     * is on its way: a lesson nobody writes, or one its checks set aside.
     */
    suspend fun followLesson(
        lessonId: UUID,
        asked: Boolean,
        generationId: String?,
    ) {
        lessonReadiness.followRun(generationId)
        lessonReadiness.follow(read = { cache.request(shows = null) { readiness(it, lessonId) } }) { answer ->
            val waiting = asked && answer.status == LessonReadiness.Status.NOT_STARTED
            if (!waiting) lesson = answer.toState(lessonId)
            !answer.setAside &&
                (waiting || answer.status == LessonReadiness.Status.GENERATING || answer.status == LessonReadiness.Status.FAILED)
        }
    }

    /** Follows the run [wait] names, once a visit: one already written, or gone, has ended. */
    fun followStop(
        wait: StopWait,
        goalId: UUID,
        generationId: String?,
    ) {
        if (followedStop) return
        followedStop = true
        val scope = CoroutineScope(viewModelScope.coroutineContext + Job(viewModelScope.coroutineContext.job))
        stopScope = scope
        val followed =
            if (wait == StopWait.Mock) {
                val paper = mockPaper(scope, goalId)
                paper.start()
                reconnect = paper::retry
                paper.run to paper.idle
            } else {
                if (generationId == null) return
                val stopFollower = GenerationFollower(wait.kind, scope, source)
                stopFollower.follow(generationId)
                reconnect = stopFollower::retry
                stopFollower.run to MutableStateFlow(false)
            }
        stopRun = followed.first
        scope.launch {
            combine(followed.first, followed.second, ::endOf).collect { end ->
                stopEnd = end
                if (end != null) stopRun = null
            }
        }
    }

    /** Follows the stop's run again after its updates were lost. */
    fun reconnectStop() {
        reconnect?.invoke()
    }

    /** A start after the run answered with another wait, which may name the same run (a mock's never names one): it's followed afresh. */
    private fun forgetStop() {
        stopScope?.cancel()
        stopScope = null
        reconnect = null
        stopRun = null
        stopEnd = null
        followedStop = false
        stopAttempt++
    }
}

/** How the run writing a stop that isn't a lesson ended; `Written` also once nothing is writing it anymore. */
enum class StopEnd { Written, Stopped }

private fun endOf(
    run: GenerationRun,
    idle: Boolean,
): StopEnd? =
    when {
        idle || run.status == GenerationRun.Status.Ready -> StopEnd.Written
        run.isStopped -> StopEnd.Stopped
        else -> null
    }

private fun LessonReadiness.toState(lessonId: UUID) =
    LessonState(
        lessonId,
        status,
        setAside,
    )
