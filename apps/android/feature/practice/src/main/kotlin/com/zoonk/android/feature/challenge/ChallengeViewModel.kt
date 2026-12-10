package com.zoonk.android.feature.challenge

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.ChallengeGeneration
import com.zoonk.api.models.ChallengeStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID

enum class StartProblem { Failed, PlusRequired }

data class ChallengeUi(
    val planItemId: UUID,
    val starting: Boolean = false,
    val slow: Boolean = false,
    val problem: StartProblem? = null,
    val writing: Boolean = false,
    val refused: Limit? = null,
    val opening: AppRoute? = null,
)

/** Plays main's `ChallengeClient`: starting opens the block, writing its questions first when it has none. */
class ChallengeViewModel(
    planItemId: UUID,
    private val sessionId: String?,
    private val store: ChallengeStore,
    generations: GenerationSource,
) : ViewModel() {
    private val mutableUi = MutableStateFlow(ChallengeUi(planItemId = planItemId))
    val ui: StateFlow<ChallengeUi> = mutableUi.asStateFlow()

    val challenge get() = store.challenges[mutableUi.value.planItemId]

    private val follower =
        GenerationFollower(
            kind = GenerationKind.ChallengeQuestions,
            scope = viewModelScope,
            source = generations,
            restart = { (writeQuestions() as? Written.Following)?.generationId },
        )
    val run: StateFlow<GenerationRun> = follower.run
    val canRestart: Boolean get() = follower.canRestart

    private var starting: Job? = null

    fun start() {
        if (starting?.isActive == true) return
        mutableUi.update { it.copy(starting = true, slow = false, problem = null) }
        starting =
            viewModelScope.launch {
                val slow = launch { delay(SLOW_MILLIS).also { mutableUi.update { it.copy(slow = true) } } }
                // A retry after the timeout is safe: a started block resumes.
                val outcome = withTimeoutOrNull(TIMEOUT_MILLIS) { startOnce(afterWriting = false) } ?: Outcome.Failed
                slow.cancel()
                settle(outcome)
            }
    }

    fun retryWriting() = follower.retry()

    /** Opened once: the screen navigates and clears it, so returning never opens it twice. */
    fun opened() = mutableUi.update { it.copy(opening = null) }

    private sealed interface Outcome {
        data object Started : Outcome

        data object Writing : Outcome

        /** The challenge changed (its lessons aren't done, the day's time used up): the intro is read again. */
        data object Reread : Outcome

        data object PlusRequired : Outcome

        data object SignUpRequired : Outcome

        data object Failed : Outcome
    }

    private suspend fun startOnce(afterWriting: Boolean): Outcome =
        when (val result = store.start(mutableUi.value.planItemId, afterWriting)) {
            is MutationResult.Done -> open(result.value)
            is MutationResult.Failed -> failedStart(result, afterWriting)
            MutationResult.Obsolete -> Outcome.Failed
        }

    private suspend fun failedStart(
        failed: MutationResult.Failed,
        afterWriting: Boolean,
    ): Outcome =
        when {
            failed.code in REREAD_CODES -> {
                Outcome.Reread
            }

            // A kept intro can say Start after another device already finished this block.
            failed.code == "BLOCK_FINISHED" -> {
                challenge.state.value.value
                    ?.blockId
                    ?.let(::openBlock)
                    ?: Outcome.Failed
            }

            failed.code == "PLUS_REQUIRED" -> {
                Outcome.PlusRequired
            }

            failed.code == "SIGN_UP_REQUIRED" -> {
                Outcome.SignUpRequired
            }

            failed.code == "QUESTIONS_NEEDED" && !afterWriting -> {
                write()
            }

            else -> {
                Outcome.Failed
            }
        }

    private sealed interface Written {
        data class Following(
            val generationId: String,
        ) : Written

        data object Ready : Written

        data class Refused(
            val limit: Limit,
        ) : Written

        data object Failed : Written
    }

    private suspend fun writeQuestions(): Written =
        when (val result = store.writeQuestions(mutableUi.value.planItemId)) {
            is MutationResult.Done -> {
                val generationId = result.value.generationId
                if (result.value.status == ChallengeGeneration.Status.GENERATING && generationId != null) {
                    Written.Following(generationId)
                } else {
                    Written.Ready
                }
            }

            is MutationResult.Failed -> {
                Limit.of(result)?.let(Written::Refused) ?: Written.Failed
            }

            MutationResult.Obsolete -> {
                Written.Failed
            }
        }

    private suspend fun write(): Outcome =
        when (val written = writeQuestions()) {
            is Written.Following -> {
                mutableUi.update { it.copy(writing = true) }
                follower.follow(written.generationId)
                followWriting()
                Outcome.Writing
            }

            Written.Ready -> {
                startOnce(afterWriting = true)
            }

            is Written.Refused -> {
                mutableUi.update { it.copy(refused = written.limit) }
                Outcome.Writing
            }

            Written.Failed -> {
                Outcome.Failed
            }
        }

    /** Ready, or failed while writing: either way the challenge starts with the questions it has. */
    private fun followWriting() {
        viewModelScope.launch {
            follower.run.first { it.status == GenerationRun.Status.Ready || it.failure == GenerationFailure.Generation }
            val outcome = startOnce(afterWriting = true)
            if (outcome != Outcome.Started) mutableUi.update { it.copy(writing = false) }
            settle(outcome)
        }
    }

    private fun settle(outcome: Outcome) {
        when (outcome) {
            Outcome.Started -> {}

            Outcome.Writing -> {
                mutableUi.update { it.copy(starting = false, slow = false) }
            }

            Outcome.Reread -> {
                reread()
            }

            Outcome.PlusRequired -> {
                reread(StartProblem.PlusRequired)
            }

            Outcome.SignUpRequired -> {
                mutableUi.update { it.copy(starting = false, slow = false, refused = Limit.SignUpRequired) }
            }

            Outcome.Failed -> {
                mutableUi.update { it.copy(starting = false, slow = false, problem = StartProblem.Failed) }
            }
        }
    }

    private fun reread(problem: StartProblem? = null) {
        viewModelScope.launch {
            challenge.refresh()
            mutableUi.update { it.copy(starting = false, slow = false, problem = problem) }
        }
    }

    private fun open(start: ChallengeStart): Outcome = openBlock(start.blockId, start.sessionId.toString())

    private fun openBlock(
        blockId: UUID,
        session: String? = sessionId,
    ): Outcome {
        mutableUi.update { it.copy(opening = AppRoute.Checkpoint(blockId.toString(), session)) }
        return Outcome.Started
    }

    private companion object {
        const val SLOW_MILLIS = 10_000L
        const val TIMEOUT_MILLIS = 45_000L

        // A challenge whose lessons remain returns a conflict.
        val REREAD_CODES = setOf("CONFLICT")
    }
}
