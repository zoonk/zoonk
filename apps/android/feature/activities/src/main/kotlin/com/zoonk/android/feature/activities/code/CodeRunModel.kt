package com.zoonk.android.feature.activities.code

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LocalClock
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.time.Clock
import java.util.UUID

class ServerRun(
    val source: RunSource,
    val run: ProgramRun,
)

sealed interface ServerRunIssue {
    data object Offline : ServerRunIssue

    data object Unavailable : ServerRunIssue

    /** Over [MAX_CODE_BYTES], which our servers never run: only a shorter program runs. */
    data object TooLong : ServerRunIssue

    data class Limited(
        val limit: Limit,
    ) : ServerRunIssue
}

/**
 * A code runner's runs on our servers (a [ProgramLanguage] with no interpreter) for one step: whether one is going and how far it got,
 * held for the step's visit, so a run still lands after a rotation and a run that lands after the learner left shows
 * nothing. Running the same program on the same input again after a lost connection or a server error asks with the same request, which
 * the server answers without running or charging it twice.
 */
class CodeRunModel(
    private val runs: CodeRuns,
    /** What a refusal is stamped with as it arrives: the screen's clock, which counts its wait down. */
    private val clock: Clock,
) : ViewModel() {
    private var job: Job? = null

    /** The step on screen, until the learner leaves it; a run still going then stops. */
    val visit = Visit(onEnd = { job?.cancel() })

    var isRunning by mutableStateOf(false)
        private set

    var phase by mutableStateOf<CodeRunPhase?>(null)
        private set

    val result = visit.outcome<ServerRun>()

    val issue = visit.outcome<ServerRunIssue>()

    private var unanswered: Unanswered? = null

    fun clearResult() {
        result.clear()
        if (issue.value !is ServerRunIssue.Limited) issue.clear()
    }

    fun run(
        source: RunSource,
        language: String,
    ) {
        if (isRunning) return
        if (isCodeTooLong(source.code)) {
            issue.send(visit.number, ServerRunIssue.TooLong)
            return
        }
        val requestId = unanswered?.takeIf { it.source == source && it.language == language }?.requestId ?: UUID.randomUUID()
        val started = visit.number
        unanswered = Unanswered(requestId, source, language)
        issue.clear()
        isRunning = true
        phase = null
        job =
            viewModelScope.launch {
                try {
                    runs.run(requestId, language, source.code, source.input).collect { update ->
                        when (update) {
                            is CodeRunUpdate.Phase -> phase = update.phase
                            is CodeRunUpdate.Ended -> end(started, source, update.result)
                        }
                    }
                } finally {
                    isRunning = false
                    phase = null
                }
            }
    }

    private fun end(
        started: Int,
        source: RunSource,
        result: MutationResult<ProgramRun>,
    ) {
        val limit = (result as? MutationResult.Failed)?.let { Limit.of(it, clock.instant()) }
        // A dropped connection or a server error may have run it, so the same code and input ask again by its request and get
        // that run's answer; a result or a refusal is the request's answer.
        val mayHaveRun = result is MutationResult.Failed && (result.error == ApiError.Network || (result.status ?: 0) >= SERVER_ERROR)
        if (!mayHaveRun) unanswered = null

        when {
            result is MutationResult.Done && result.value.stop != ProgramStop.Unavailable -> {
                this.result.send(started, ServerRun(source, result.value))
            }

            limit != null -> {
                issue.send(started, ServerRunIssue.Limited(limit))
            }

            result is MutationResult.Failed && result.code == CODE_TOO_LONG -> {
                issue.send(started, ServerRunIssue.TooLong)
            }

            result is MutationResult.Failed && result.error == ApiError.Network -> {
                issue.send(started, ServerRunIssue.Offline)
            }

            result != MutationResult.Obsolete -> {
                issue.send(started, ServerRunIssue.Unavailable)
            }
        }
    }

    private class Unanswered(
        val requestId: UUID,
        val source: RunSource,
        val language: String,
    )
}

@Composable
internal fun codeRunModel(key: String): CodeRunModel {
    val runs = LocalCodeRuns.current
    val clock = LocalClock.current
    val model = viewModel(key = "codeRun:$key") { CodeRunModel(runs, clock) }
    VisitOf(model.visit)
    return model
}

private const val SERVER_ERROR = 500
