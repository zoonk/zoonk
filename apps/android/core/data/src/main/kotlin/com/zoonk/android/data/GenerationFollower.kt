package com.zoonk.android.data

import com.zoonk.api.models.Generation
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

enum class GenerationFailure {
    /** The updates stopped, though the run may still be working. */
    Connection,
    Generation,
    NotStarted,
}

/** Server milliseconds of a step's first report of each state. */
data class StepTimes(
    val started: Long? = null,
    val completed: Long? = null,
)

/** A run that failed or never started waits for its Try again; a lost connection doesn't. */
val GenerationRun.isStopped: Boolean get() = status == GenerationRun.Status.Failed && failure != GenerationFailure.Connection

/** Main's `toAwaitedRun`: only the lesson's readiness says whether its writing stopped, so a lesson's wait shows a failed run as working. */
val GenerationRun.awaited: GenerationRun
    get() = if (status == GenerationRun.Status.Failed) copy(status = GenerationRun.Status.Following, failure = null) else this

data class GenerationRun(
    val status: Status = Status.Waiting,
    val failure: GenerationFailure? = null,
    val steps: Map<String, StepState> = emptyMap(),
    val stepTimes: Map<String, StepTimes> = emptyMap(),
    /** This device's clock minus the server's, from the events response's Date header. */
    val clockOffsetMillis: Long? = null,
    /** The newest skill the run's skill graph wrote, while it writes them. */
    val skillName: String? = null,
    val firstLesson: GenerationFirstLesson? = null,
    val id: String? = null,
    val ended: Boolean = false,
    /** Why the run says it failed; null for one that stopped without saying. */
    val failureReason: String? = null,
) {
    enum class Status { Waiting, Following, Ready, Failed }
}

data class GenerationFirstLesson(
    val id: String,
    val title: String? = null,
    val minutes: Int? = null,
    val ready: Boolean = false,
    val done: Boolean = false,
    val stopped: Boolean = false,
    val line: String? = null,
    val picture: com.zoonk.api.models.LessonIcon? = null,
)

interface GenerationSource {
    fun events(id: String): Flow<GenerationEvent>

    suspend fun status(id: String): Generation.Status
}

/** Asks [current] again at each read, so it reads as whoever is signed in by then. */
fun generationSource(current: () -> GenerationSource): GenerationSource =
    object : GenerationSource {
        override fun events(id: String) = current().events(id)

        override suspend fun status(id: String) = current().status(id)
    }

/**
 * Follows one run for a screen, as main's `useWorkflowRun` does: it waits for the run's id, follows
 * its events (moving to a run it joined), reads its status when the stream ends, and never gives up
 * silently. Starting a run again is [retry]'s, from the learner's tap.
 */
class GenerationFollower(
    private val kind: GenerationKind,
    private val scope: CoroutineScope,
    private val source: GenerationSource,
    /** Asks for the run's id while it isn't known: a run saves it a few seconds after it starts. */
    private val readGenerationId: (suspend () -> String?)? = null,
    /** Starts the work again; null when there's nothing left to write. Throws when it couldn't start. */
    private val restart: (suspend () -> String?)? = null,
) {
    private val state = MutableStateFlow(GenerationRun())
    val run: StateFlow<GenerationRun> = state.asStateFlow()

    /** Without it, a run that stopped or never started has no Try again: there's nothing to start. */
    val canRestart: Boolean = restart != null

    private var job: Job? = null
    private var followed: String? = null
    private val replaced = mutableSetOf<String>()

    fun follow(generationId: String?) {
        followed = generationId?.takeUnless { it in replaced }
        state.value = GenerationRun()
        start()
    }

    fun retry() {
        when (state.value.failure ?: return) {
            GenerationFailure.Connection -> {
                state.update { it.copy(status = GenerationRun.Status.Waiting, failure = null) }
                start()
            }

            GenerationFailure.Generation, GenerationFailure.NotStarted -> {
                val restart = restart ?: return
                followed?.let(replaced::add)
                followed = null
                state.value =
                    GenerationRun(firstLesson = state.value.firstLesson)
                job?.cancel()
                job =
                    scope.launch {
                        val id =
                            try {
                                restart()
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                // The restart's write reports its own failure.
                                fail(GenerationFailure.NotStarted, reported = false)
                                return@launch
                            }
                        if (id == null) {
                            state.update { it.copy(status = GenerationRun.Status.Ready) }
                        } else {
                            followed = id
                            followLoop()
                        }
                    }
            }
        }
    }

    /** Whether this still follows [generationId], or is starting a run again that may be it. */
    fun isFollowing(generationId: String): Boolean =
        job?.isActive == true && (followed == null || generationId == followed || generationId == state.value.id)

    fun stop() {
        job?.cancel()
        job = null
    }

    private fun start() {
        job?.cancel()
        job = scope.launch { followLoop() }
    }

    private suspend fun followLoop() {
        var id = followed ?: awaitId() ?: return
        var readAgain = false
        while (true) {
            followed = id
            val before = state.updateAndGet { it.copy(id = id, ended = false, status = GenerationRun.Status.Following) }
            when (val ending = stream(id)) {
                Ending.Ready -> {
                    return state.update { it.copy(ended = true, status = GenerationRun.Status.Ready) }
                }

                Ending.Stopped -> {
                    return fail(GenerationFailure.Generation)
                }

                Ending.Cancelled -> {
                    return fail(GenerationFailure.Generation, reported = false)
                }

                Ending.Lost -> {
                    return fail(GenerationFailure.Connection)
                }

                is Ending.Joined -> {
                    id = ending.id
                    readAgain = false
                }

                Ending.Closed -> {
                    if (state.value.status == GenerationRun.Status.Ready) {
                        return state.update { it.copy(ended = true) }
                    }
                    when (readStatus(id)) {
                        Generation.Status.COMPLETED -> {
                            return state.update { it.copy(ended = true, status = GenerationRun.Status.Ready) }
                        }

                        Generation.Status.FAILED -> {
                            return fail(GenerationFailure.Generation)
                        }

                        Generation.Status.CANCELLED -> {
                            return fail(GenerationFailure.Generation, reported = false)
                        }

                        null -> {
                            return fail(GenerationFailure.Connection)
                        }

                        Generation.Status.PENDING, Generation.Status.RUNNING -> {
                            delay(REOPEN_DELAY)
                        }

                        // The API closes the stream of a run it no longer counts as working at once, so one read again
                        // that brings nothing more has ended.
                        Generation.Status.UNKNOWN_DEFAULT_OPEN_API -> {
                            if (readAgain && state.value == before) return fail(GenerationFailure.Generation)
                            readAgain = true
                            delay(REOPEN_DELAY)
                        }
                    }
                }
            }
        }
    }

    private suspend fun awaitId(): String? {
        state.update { it.copy(status = GenerationRun.Status.Waiting) }
        val id =
            if (kind == GenerationKind.MockPaper) {
                pollId()
            } else {
                withTimeoutOrNull(NOT_STARTED_AFTER) { pollId() }
            }
        if (id == null) fail(GenerationFailure.NotStarted)
        return id
    }

    private suspend fun pollId(): String {
        while (true) {
            val read = readGenerationId?.let { runCatchingApi { it() } }
            if (read != null && read !in replaced) return read
            delay(ID_POLL)
        }
    }

    /** A crash can leave a stream open, so the run's status is checked while it's followed. */
    private suspend fun stream(id: String): Ending =
        coroutineScope {
            val ending = CompletableDeferred<Ending>()
            val events =
                launch {
                    try {
                        source.events(id).collect { event ->
                            apply(event)?.let { ending.complete(it) }
                        }
                        ending.complete(Ending.Closed)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: ApiException) {
                        // A run the API doesn't know won't come back by reconnecting; Try again starts it over, as on main.
                        ending.complete(if (e.error == ApiError.NotFound) Ending.Stopped else Ending.Lost)
                    } catch (e: Exception) {
                        ending.complete(Ending.Lost)
                    }
                }
            val check =
                launch {
                    while (true) {
                        delay(STATUS_CHECK)
                        val status = readStatus(id)
                        if (status == Generation.Status.FAILED) ending.complete(Ending.Stopped)
                        if (status == Generation.Status.CANCELLED) ending.complete(Ending.Cancelled)
                    }
                }
            ending.await().also {
                events.cancel()
                check.cancel()
            }
        }

    private fun apply(event: GenerationEvent): Ending? {
        val place = kind.steps[event.step]
        if (event.status == "error" || event.step == "workflowError") {
            state.update { it.copy(failureReason = event.reason) }
            return Ending.Stopped
        }
        if (place == StepPlace.Join) return event.entityId?.takeUnless { it == followed }?.let(Ending::Joined)
        val step = if (event.status == "completed") StepState.Completed else StepState.Started

        state.update { run ->
            val times = run.stepTimes[event.step] ?: StepTimes()
            val at = event.at
            val newTimes =
                when {
                    at == null -> times
                    step == StepState.Started && times.started == null -> times.copy(started = at)
                    step == StepState.Completed && times.completed == null -> times.copy(completed = at)
                    else -> times
                }
            run.copy(
                steps = run.steps + (event.step to if (run.steps[event.step] == StepState.Completed) StepState.Completed else step),
                stepTimes = run.stepTimes + (event.step to newTimes),
                // The first connection's offset holds for the run, so a reconnect never moves when it began.
                clockOffsetMillis = run.clockOffsetMillis ?: event.clockOffsetMillis,
                skillName = event.skillName ?: run.skillName,
                firstLesson =
                    when {
                        event.step == "writeFirstLesson" && event.lessonId != null -> {
                            val known = run.firstLesson?.takeIf { it.id == event.lessonId }
                            GenerationFirstLesson(
                                event.lessonId,
                                event.lessonTitle ?: known?.title,
                                event.lessonMinutes ?: known?.minutes,
                                ready = known?.ready == true,
                            )
                        }

                        event.step == "firstLessonReady" && event.lessonId != null -> {
                            val known = run.firstLesson?.takeIf { it.id == event.lessonId }
                            GenerationFirstLesson(event.lessonId, known?.title, known?.minutes, ready = true)
                        }

                        else -> {
                            run.firstLesson
                        }
                    },
            )
        }
        if (!kind.isDone(state.value.steps)) return null
        state.update { it.copy(status = GenerationRun.Status.Ready) }
        return Ending.Ready.takeUnless { state.value.firstLesson?.ready == false }
    }

    private suspend fun readStatus(id: String): Generation.Status? = runCatchingApi { source.status(id) }

    /** A lost connection is the device's, and a cancelled run was replaced or stopped on purpose: neither is reported. */
    private fun fail(
        failure: GenerationFailure,
        reported: Boolean = failure != GenerationFailure.Connection,
    ) {
        state.update { it.copy(status = GenerationRun.Status.Failed, failure = failure, ended = failure != GenerationFailure.Connection) }
        if (!reported) return
        ShownFailures.report(
            if (failure == GenerationFailure.NotStarted) ShownFailure.PreparationNotStarted else ShownFailure.PreparationFailed,
        )
    }

    private sealed interface Ending {
        data object Ready : Ending

        data object Stopped : Ending

        data object Cancelled : Ending

        data object Lost : Ending

        /** The stream ended without the run saying how: its status says. */
        data object Closed : Ending

        data class Joined(
            val id: String,
        ) : Ending
    }

    private companion object {
        val ID_POLL = 2.seconds
        val NOT_STARTED_AFTER = 45.seconds

        /** A stream can close while its run still works, as when a function times out. */
        val REOPEN_DELAY = 1500.milliseconds
        val STATUS_CHECK = 120.seconds
    }
}

private suspend fun <T> runCatchingApi(read: suspend () -> T): T? =
    try {
        read()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }

/**
 * Lesson 1 is the goal's opening as the server read it: an answer since the run began (a higher level) can have replaced it
 * or left none, so the run's own lesson counts only while its id is the goal's, and then only for whether it's ready.
 */
fun GenerationFirstLesson?.withRead(
    read: com.zoonk.api.models.OnboardingFirstLesson?,
    readGenerationId: String? = null,
    runId: String? = null,
): GenerationFirstLesson? {
    if (read == null) return null
    val saved =
        GenerationFirstLesson(
            read.id.toString(),
            read.title,
            read.minutes.toInt(),
            line = read.line,
            picture = read.picture,
            ready = read.status.value == "ready",
            done =
                read.status.value == "done",
            stopped = read.status.value == "stopped" && (runId == null || runId == readGenerationId),
        )
    if (this == null || read.id.toString() != id) return saved
    if (saved.done || saved.ready) return saved
    if (done || ready) return saved.copy(done = done, ready = ready, stopped = false)
    return saved
}
