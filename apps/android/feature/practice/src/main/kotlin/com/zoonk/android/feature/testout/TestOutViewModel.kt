package com.zoonk.android.feature.testout

import android.os.SystemClock
import androidx.compose.runtime.Immutable
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.practice.UndoState
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.story.ReachedFacts
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.FinishedChapter
import com.zoonk.api.models.Milestone
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OwnedCertificateFacts
import com.zoonk.api.models.StartTestOut200Response
import com.zoonk.api.models.TestOut
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

/** A test-out's result; one opened again after it was sent celebrates nothing. */
@Immutable
data class TestOutOutcome(
    val passed: Boolean,
    val correct: Int,
    /** Fewer than [total] when the learner stopped early. */
    val answered: Int,
    /** The test's questions. */
    val total: Int,
    val skippedLessons: Int,
    /** For its Undo; null when nothing was skipped or the skip can't be undone anymore. */
    val changeId: UUID?,
    val ceremony: Milestone? = null,
    val reached: ReachedFacts? = null,
    val certificates: List<OwnedCertificateFacts> = emptyList(),
    /** The chapter this test-out finished, for its mind map; a result opened again names none. */
    val finishedChapter: FinishedChapter? = null,
    /** The onboarding missions finishing it finished; a result opened again names none. */
    val missions: OnboardingMissions? = null,
)

@Immutable
data class TestOutUi(
    /** The sitting, once the learner's tap opened it or a link named it. */
    val testOutId: UUID? = null,
    val starting: Boolean = false,
    val writing: Boolean = false,
    val refused: Limit? = null,
    val startFailed: Boolean = false,
    val nothingToSkip: Boolean = false,
    /** Answers given, saved or on their way: the next question is `questions[given]`. Null until the sitting is read. */
    val given: Int? = null,
    /** The last answer's save or the finish is on its way. */
    val pending: Boolean = false,
    val failures: Int = 0,
    val outcome: TestOutOutcome? = null,
    val celebrate: Boolean = false,
    val undo: UndoState = UndoState.Idle,
)

/**
 * A test-out of a chapter or a language level (main's `TestOutRun`). The learner's tap on an offer opens this screen,
 * which starts the sitting once; its id outlives the process, so a restore reads the sitting instead of starting
 * again. Each answer is saved in order as it's given, so leaving keeps them, and "Stop and use my answers" ends it
 * with the ones saved.
 */
class TestOutViewModel(
    private val goalId: UUID,
    private val subject: TestOutSubject?,
    opened: UUID?,
    private val store: TestOutStore,
    private val plans: PlanStore,
    generations: GenerationSource,
    private val saved: SavedStateHandle,
    now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel() {
    private val mutableUi = MutableStateFlow(TestOutUi(testOutId = saved.get<String>(SITTING)?.let(UUID::fromString) ?: opened))
    val ui: StateFlow<TestOutUi> = mutableUi.asStateFlow()

    fun testOut(id: UUID) = store.testOuts[TestOutKey(goalId, id)]

    private val follower =
        GenerationFollower(
            kind = GenerationKind.TestOutQuestions,
            scope = viewModelScope,
            source = generations,
            restart = ::restartWriting,
        )
    val run: StateFlow<GenerationRun> = follower.run
    val canRestart: Boolean get() = follower.canRestart

    private val queue = ArrayDeque<Pair<String, Pair<Answer, Long>>>()
    private var saving = false
    private var finishesWhenSaved = false
    private var finishing = false
    private var saveFailures = 0
    private var finishFailures = 0
    internal val questionClock = QuestionClock(now)

    init {
        // The tap that opened this screen asked for the sitting; a restore already has its id.
        if (mutableUi.value.testOutId == null && subject != null) start()
    }

    /** Opens the sitting: from the offer's tap, or Start again after it failed or was refused. */
    fun start() {
        val subject = subject ?: return
        val ui = mutableUi.value
        if (ui.starting || ui.writing) return
        mutableUi.update { it.copy(starting = true, startFailed = false, refused = null) }
        viewModelScope.launch {
            when (val started = startSitting(subject)) {
                is Started.Writing -> follow(started.generationId)
                else -> mutableUi.update { it.copy(starting = false) }
            }
        }
    }

    fun retryWriting() = follower.retry()

    /** Goes on from the sitting as read: its saved answers, or its recorded result. Reading never finishes it. */
    fun begin(sitting: TestOut) {
        val result = sitting.result
        val ui = mutableUi.value
        when {
            ui.outcome != null -> {}

            result != null -> {
                mutableUi.update {
                    it.copy(outcome = result.outcome(), undo = if (result.undone) UndoState.Done else UndoState.Idle)
                }
            }

            ui.given == null -> {
                questionClock.restart()
                // Every answer saved without a result: the finish didn't arrive, so it opens on its Try again.
                if (sitting.total > 0 && sitting.answered >= sitting.total) finishFailures = 1
                mutableUi.update { it.copy(given = sitting.answered.toInt()) }
                publish()
            }
        }
    }

    fun answer(
        questions: List<Question>,
        question: Question,
        answer: Answer,
    ) {
        val ui = mutableUi.value
        val given = ui.given ?: return
        if (ui.failures > 0 || ui.pending || questions.getOrNull(given)?.itemId != question.itemId) return
        queue.addLast(question.itemId to (answer to questionClock.durationMs()))
        questionClock.restart()
        if (given + 1 >= questions.size) finishesWhenSaved = true
        mutableUi.update { it.copy(given = given + 1) }
        saveQueued()
    }

    /** "Stop and use my answers": it ends once the answers given are saved. */
    fun stop() {
        finishesWhenSaved = true
        if (!saving && queue.isEmpty()) finish() else publish()
    }

    /** Try again: the answer that didn't save, or the finish. */
    fun retry() {
        if (saveFailures > 0) saveQueued() else finish()
    }

    fun undo() {
        val changeId = mutableUi.value.outcome?.changeId ?: return
        if (mutableUi.value.undo == UndoState.Pending) return
        mutableUi.update { it.copy(undo = UndoState.Pending) }
        viewModelScope.launch {
            val undone = plans.undo(goalId, changeId)
            mutableUi.update { it.copy(undo = if (undone is MutationResult.Done) UndoState.Done else UndoState.Failed) }
        }
    }

    private fun saveQueued() {
        val id = mutableUi.value.testOutId ?: return
        if (saving) return
        saving = true
        publish()
        viewModelScope.launch {
            while (queue.isNotEmpty()) {
                val (itemId, given) = queue.first()
                when (store.answer(TestOutKey(goalId, id), itemId, given.first, given.second)) {
                    is MutationResult.Done -> {
                        queue.removeFirst()
                        saveFailures = 0
                    }

                    is MutationResult.Failed -> {
                        saving = false
                        saveFailures++
                        publish()
                        return@launch
                    }

                    MutationResult.Obsolete -> {
                        saving = false
                        publish()
                        return@launch
                    }
                }
            }
            saving = false
            publish()
            if (finishesWhenSaved) finish()
        }
    }

    private fun finish() {
        val id = mutableUi.value.testOutId ?: return
        if (finishing) return
        finishing = true
        publish()
        viewModelScope.launch {
            when (val finished = store.finish(TestOutKey(goalId, id))) {
                is MutationResult.Done -> {
                    finishing = false
                    finishFailures = 0
                    val outcome = finished.value.result?.outcome(finished.value)
                    mutableUi.update { it.copy(outcome = outcome, celebrate = outcome != null) }
                    publish()
                }

                is MutationResult.Failed -> {
                    finishing = false
                    finishFailures++
                    publish()
                }

                MutationResult.Obsolete -> {
                    finishing = false
                    publish()
                }
            }
        }
    }

    private fun publish() {
        mutableUi.update {
            it.copy(
                pending = finishing || ((finishesWhenSaved || saveFailures > 0) && saving),
                failures = maxOf(saveFailures, finishFailures),
            )
        }
    }

    /** The follower's restart: the new run's id, null once the questions are ready, or a throw when it didn't start. */
    private suspend fun restartWriting(): String? {
        val subject = subject ?: error("A sitting opened by its id can't start again")
        return when (val started = startSitting(subject)) {
            is Started.Writing -> started.generationId
            Started.Ready, Started.Stopped -> null
            Started.Failed -> error("The questions weren't written")
        }
    }

    private fun follow(generationId: String) {
        mutableUi.update { it.copy(starting = false, writing = true) }
        follower.follow(generationId)
        viewModelScope.launch {
            follower.run.first { it.status == GenerationRun.Status.Ready }
            mutableUi.value.testOutId?.let { testOut(it).refresh() }
            mutableUi.update { it.copy(writing = false) }
        }
    }

    private sealed interface Started {
        data class Writing(
            val generationId: String,
        ) : Started

        data object Ready : Started

        /** Nothing to skip, or refused: the screen says which. */
        data object Stopped : Started

        data object Failed : Started
    }

    private suspend fun startSitting(subject: TestOutSubject): Started =
        when (val result = store.start(goalId, subject)) {
            is MutationResult.Done -> {
                when (val started = result.value) {
                    is StartTestOut200Response.TestOutValue -> {
                        saved[SITTING] = started.value.id.toString()
                        mutableUi.update { it.copy(testOutId = started.value.id) }
                        started.value.generationId?.let(Started::Writing) ?: Started.Ready
                    }

                    is StartTestOut200Response.NothingToSkipValue -> {
                        mutableUi.update { it.copy(nothingToSkip = true) }
                        Started.Stopped
                    }
                }
            }

            is MutationResult.Failed -> {
                val limit = Limit.of(result)
                mutableUi.update { it.copy(refused = limit, startFailed = limit == null) }
                if (limit == null) Started.Failed else Started.Stopped
            }

            MutationResult.Obsolete -> {
                Started.Stopped
            }
        }

    private companion object {
        const val SITTING = "testOutId"
    }
}

private fun com.zoonk.api.models.TestOutResult.outcome(finished: TestOut? = null): TestOutOutcome {
    val celebration = finished?.celebration
    return TestOutOutcome(
        passed = passed,
        correct = correct.toInt(),
        answered = answered.toInt(),
        total = total.toInt(),
        skippedLessons = lessonsSkipped.toInt(),
        changeId = changeId,
        ceremony = celebration?.ceremony,
        reached = celebration?.let { ReachedFacts(it.reached.level, it.reached.energy) },
        certificates = celebration?.certificates.orEmpty(),
        finishedChapter = celebration?.finishedChapter,
        missions = finished?.onboardingMissions,
    )
}
