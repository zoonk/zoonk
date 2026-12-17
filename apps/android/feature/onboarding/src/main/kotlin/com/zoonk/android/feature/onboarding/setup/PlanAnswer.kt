package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.StepState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.nullable
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

/** The plan's answer for what's asked now (null while it's on its way), the first ready one and the last that came. */
internal class PlanAnswer<T>(
    val answer: T?,
    val first: T?,
    val last: T?,
    val status: PollStatus,
    val restart: () -> Unit,
)

/**
 * Asks every few seconds while the plan isn't [ready], then once for each new [query], keeping each
 * answer so going back to an earlier choice needs no new one. After the first answer, days tapped in
 * a row ask once; [paused] stops asking again a plan whose run stopped, and [planMade] asks again at
 * once when the run says the plan exists. The first and last answers,
 * the ask out and a failed ask outlive the screen's recreation, as the choices they decide do. The
 * latest enabled [query] goes once the ask out comes back, whose answer still counts, so abandoned
 * ones are never sent; an ask unanswered for 45 seconds fails while it's still out. [resources] must
 * send one ask at a time themselves, since a setup left and opened again doesn't know what's out.
 */
@Composable
internal fun <Q : Any, T : Any> rememberPlanAnswer(
    resources: KeyedResources<Q, T>,
    query: Q,
    enabled: Boolean,
    paused: Boolean,
    planMade: Boolean,
    querySerializer: KSerializer<Q>,
    serializer: KSerializer<T>,
    ready: (T) -> Boolean,
    scope: (Q) -> String = { "" },
): PlanAnswer<T> {
    var first by rememberSaveable(stateSaver = jsonSaver(serializer.nullable)) { mutableStateOf<T?>(null) }
    var last by rememberSaveable(stateSaver = jsonSaver(serializer.nullable)) { mutableStateOf<T?>(null) }
    var lastScope by rememberSaveable { mutableStateOf(scope(query)) }
    var settled by rememberSaveable(stateSaver = jsonSaver(querySerializer)) { mutableStateOf(query) }
    var missed by rememberSaveable(query) { mutableStateOf(false) }
    val came = { value: T, answered: Q ->
        last = value
        lastScope = scope(answered)
        if (first == null && ready(value)) first = value
    }
    val asking = enabled && settled == query
    LaunchedEffect(query, enabled) {
        if (!enabled || settled == query) return@LaunchedEffect
        if (last != null) delay(SETTLE)
        val out = resources[settled]
        combine(out.state, out.isRefreshing) { state, refreshing -> state == LoadState.Loading || refreshing }.first { !it }
        out.state.value.value
            ?.let { came(it, settled) }
        settled = query
    }
    val state = if (asking) resources[query].collectShown().value else null
    val answer = (state as? LoadState.Loaded)?.value
    LaunchedEffect(answer) { answer?.let { came(it, query) } }
    val active = asking && answer?.let(ready) != true && !(paused && answer != null)
    val poll = rememberPoll(active, key = query, timeout = Duration.INFINITE) { resources[query].refreshed() }
    LaunchedEffect(planMade) { if (planMade && active) poll.restart() }
    LaunchedEffect(query, enabled, answer == null, poll.round) {
        if (!enabled || answer != null) return@LaunchedEffect
        delay(ANSWER_TIMEOUT)
        missed = true
    }
    val status = if (missed && answer == null) PollStatus.Failed else poll.status(active)
    val restart = {
        missed = false
        poll.restart()
    }
    return PlanAnswer(answer, first, answer ?: last.takeIf { lastScope == scope(query) }, status, restart)
}

internal fun <T> jsonSaver(serializer: KSerializer<T>) =
    Saver<T, String>(
        save = { ApiJson.encodeToString(serializer, it) },
        restore = { ApiJson.decodeFromString(serializer, it) },
    )

/** The run's plan exists, so what waits on it asks now instead of at its next check. */
internal val GenerationRun.planMade get() = steps["createPlan"] == StepState.Completed

/** Polling that failed reads as a lost connection, whose Try again polls again. */
internal fun GenerationRun.withPoll(failed: Boolean): GenerationRun =
    if (failed) copy(status = GenerationRun.Status.Failed, failure = GenerationFailure.Connection) else this

/** What stops a wait its reads follow: the reads, or the run itself; the run's own lost connection doesn't. */
internal fun GenerationRun.stoppedBy(pollFailed: Boolean): GenerationFailure? =
    if (pollFailed) GenerationFailure.Connection else failure.takeIf { isStopped }

private val SETTLE = 300.milliseconds

private val ANSWER_TIMEOUT = 45.seconds
