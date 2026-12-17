package com.zoonk.android.ui.components

import android.os.SystemClock
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.LongState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.PhaseStatus
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.progress
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import kotlinx.coroutines.delay
import kotlin.math.exp
import kotlin.math.roundToLong

@Composable
fun GenerationWait(
    kind: GenerationKind,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    modifier: Modifier = Modifier,
    /** When the wait began ([System.currentTimeMillis]), so a screen that takes over another's wait goes on from its bar. */
    since: Long? = null,
    share: Float? = null,
    barHasMainAction: Boolean = false,
    focusRetry: Boolean = false,
    header: (@Composable ColumnScope.() -> Unit)? = null,
) {
    Column(
        modifier = modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Row).fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (run.status == GenerationRun.Status.Failed) {
            val stoppedPlan = run.isStopped && kind == GenerationKind.Curriculum && header != null
            if (stoppedPlan) {
                Column(Modifier.semantics { liveRegion = LiveRegionMode.Assertive }, content = requireNotNull(header))
                if (barHasMainAction && onRetry != null) {
                    OutlinedButton(
                        onClick = onRetry,
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text(stringResource(R.string.generation_try_again)) }
                }
            } else {
                GenerationFailureNotice(
                    run.failure ?: GenerationFailure.Generation,
                    onRetry,
                    modifier = if (focusRetry) Modifier.focusOnShow() else Modifier,
                    barHasMainAction = barHasMainAction,
                    standalone = kind != GenerationKind.Lesson && kind != GenerationKind.Challenge,
                )
            }
        } else {
            header?.invoke(this)
            val progress = kind.progress(run)
            val shown = share ?: rememberGenerationProgress(kind, run, since)
            val weights = progress.phases.map { it.phase.seconds }
            val name = stringResource(kind.label)
            // Reading has no reported steps. Its built-plan phase only sets the meter's starting point.
            val reading = kind == GenerationKind.NoticeReading || kind == GenerationKind.GuideReading
            if (reading) {
                WaitProgress(name, shown, listOf(weights.sum()), listOf(progress.phases.last().status))
            } else {
                WaitProgress(name, shown, weights, progress.phases.map { it.status })
            }
            val activity =
                progress.phases.firstOrNull { !reading && it.status == PhaseStatus.Active }?.let {
                    stringResource(
                        it.phase.label,
                    )
                }
            val remaining = weights.sum() * (1 - shown)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    (activity ?: name).takeUnless { header != null && it == name }.orEmpty(),
                    modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (remaining >= TIME_STEP) {
                    val seconds = (remaining / TIME_STEP).roundToLong() * TIME_STEP
                    Text(
                        stringResource(R.string.mock_writing_time_left, formatDuration(seconds, currentLocale())),
                        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

/**
 * Main's `WritingSteps`: the next stop being written, as one line under its title: a dot for each of the run's real
 * steps and the name of the one it's on.
 */
@Composable
fun WritingSteps(
    kind: GenerationKind,
    run: GenerationRun,
    modifier: Modifier = Modifier,
) {
    val progress = kind.progress(run)
    val name = stringResource(kind.label)
    val active = progress.phases.firstOrNull { it.status == PhaseStatus.Active }?.let { stringResource(it.phase.label) }
    Row(
        modifier.heightIn(min = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.padding(horizontal = 2.dp).semantics { contentDescription = name },
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            progress.phases.forEach { StepDot(it.status) }
        }
        Text(
            active ?: name,
            modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun StepDot(status: PhaseStatus) {
    val color =
        when (status) {
            PhaseStatus.Active, PhaseStatus.Completed -> MaterialTheme.colorScheme.tertiary
            PhaseStatus.Failed -> MaterialTheme.zoonk.warning
            PhaseStatus.Pending -> MaterialTheme.colorScheme.surfaceContainerHighest
        }
    // The running step's ring sits 2 dp off the dot and takes no room, as main's ring does.
    val ring = Modifier.drawBehind { drawCircle(color, radius = 7.dp.toPx(), style = Stroke(2.dp.toPx())) }
    Box(Modifier.size(8.dp).then(if (status == PhaseStatus.Active) ring else Modifier).background(color, CircleShape))
}

/**
 * Main's `IndeterminateWait`: a wait that's one model call has no steps or percentage to report, so
 * it says what's coming and spins until it's there. A failed run is its screen's failure page, never
 * this wait.
 */
@Composable
fun IndeterminateWait(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    titleModifier: Modifier = Modifier,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            StepTitle(title, titleModifier)
            Text(description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
        CircularProgressIndicator(Modifier.size(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, strokeWidth = 2.dp)
    }
}

@Composable
fun rememberGenerationProgress(
    kind: GenerationKind,
    run: GenerationRun,
    since: Long? = null,
): Float {
    val progress = kind.progress(run)
    val following = run.status == GenerationRun.Status.Waiting || run.status == GenerationRun.Status.Following
    val now by ticking(following)
    val opened = rememberSaveable { now }
    return driftedShare(
        progress.share,
        progress.target,
        progress.activeMillis,
        following,
        now,
        progress.activeSince ?: since ?: opened,
    ).coerceAtLeast(startedShare(progress.phases.map { it.phase.seconds }))
}

/** Main's `GenerationTimelineProgress` on its own, for a note with no room for the phases; [share] from [rememberGenerationProgress]. */
@Composable
fun GenerationProgressBar(
    kind: GenerationKind,
    run: GenerationRun,
    share: Float,
    modifier: Modifier = Modifier,
) {
    val progress = kind.progress(run)
    WaitProgress(
        name = stringResource(kind.label),
        share = share,
        weights = progress.phases.map { it.phase.seconds },
        statuses = progress.phases.map { it.status },
        modifier = modifier,
        compact = true,
    )
}

/** A bar that has started shows a little fill, never past what its first step's part can hold while it runs. */
private fun startedShare(weights: List<Int>): Float {
    val total = weights.sumOf { it.coerceAtLeast(0) }
    val first = weights.firstOrNull()?.coerceAtLeast(0) ?: 0
    return if (total == 0) 0f else minOf(STARTED_SHARE, first.toFloat() / total * RUNNING_PART_CAP)
}

/** Main's `WritingWait`: [hint] says what happens once it's written, so a failed run leaves it out. */
@Composable
fun WritingWait(
    wait: ContentWritingWait,
    hint: String?,
    modifier: Modifier = Modifier,
    header: (@Composable ColumnScope.() -> Unit)? = null,
) {
    val run by wait.run.collectAsStateWithLifecycle()
    val generationId by wait.generationId.collectAsStateWithLifecycle()
    // GenerationWait remembers its bar's drift, which belongs to one run (main keys it by generationId too).
    key(generationId) {
        val shownHint = hint?.takeIf { run.status != GenerationRun.Status.Failed }
        GenerationWait(
            wait.kind,
            run,
            onRetry = wait::retry,
            modifier = modifier,
            header =
                if (header == null && shownHint == null) {
                    null
                } else {
                    {
                        header?.invoke(this)
                        shownHint?.let {
                            Text(
                                it,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                },
        )
    }
}

@Composable
fun GenerationFailureNotice(
    failure: GenerationFailure,
    onRetry: (() -> Unit)?,
    modifier: Modifier = Modifier,
    title: String? = null,
    description: String? = null,
    standalone: Boolean = false,
    barHasMainAction: Boolean = false,
) {
    // Main's two failures read as one: the failure was ours, and Try again is the way on.
    val (icon, titleRes, descriptionRes) =
        when (failure) {
            GenerationFailure.Connection -> {
                Triple(R.drawable.ic_wifi_off, R.string.generation_connection_lost, R.string.generation_connection_lost_description)
            }

            GenerationFailure.Generation, GenerationFailure.NotStarted -> {
                Triple(R.drawable.ic_error, R.string.generation_failed_ours, null)
            }
        }

    val notice = modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Assertive }
    val content: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(if (standalone) 8.dp else 4.dp)) {
            Text(
                title ?: stringResource(titleRes),
                modifier = Modifier.semantics { heading() },
                style = if (standalone) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleLarge,
            )
            (description ?: descriptionRes?.let { stringResource(it) })?.let {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
            if (onRetry != null) {
                val reconnect = failure == GenerationFailure.Connection
                val label = stringResource(if (reconnect) R.string.generation_reconnect else R.string.generation_try_again)
                val action = Modifier.padding(top = 8.dp).fillMaxWidth()
                if (standalone && !barHasMainAction) {
                    Button(onClick = onRetry, modifier = action) { Text(label) }
                } else {
                    OutlinedButton(onClick = onRetry, modifier = action) { Text(label) }
                }
            }
        }
    }
    if (standalone) {
        Column(notice, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(
                painterResource(icon),
                contentDescription = null,
                modifier = Modifier.size(40.dp * glyphScale()),
                tint = MaterialTheme.zoonk.warningText,
            )
            content()
        }
    } else {
        OutlinedCard(modifier = notice) {
            Row(modifier = Modifier.padding(NOTICE_PADDING), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val lineHeight = MaterialTheme.typography.titleLarge.lineHeight
                Box(Modifier.height(with(LocalDensity.current) { lineHeight.toDp() }), contentAlignment = Alignment.Center) {
                    Icon(
                        painterResource(icon),
                        contentDescription = null,
                        modifier = Modifier.size(TEXT_ICON_SIZE * glyphScale()),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                content()
            }
        }
    }
}

/** An icon beside text is the text's size (main's `size-4`). */
private val TEXT_ICON_SIZE = 16.dp

@Composable
private fun WaitProgress(
    name: String,
    share: Float,
    weights: List<Int>,
    statuses: List<PhaseStatus>,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
) {
    val shown by animateFloatAsState(share, label = "generation progress")
    val fill = MaterialTheme.colorScheme.tertiary
    MeterParts(
        parts =
            phaseFills(shown, weights, statuses).zip(weights) { part, weight ->
                MeterPart(MeterPart.Fill.Solid(fill, part), weight.toFloat())
            },
        height = if (compact) 6.dp else 12.dp,
        contentDescription = name,
        modifier = modifier.semantics { progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate },
    )
}

/**
 * The time each second while the run is followed, for the bar's drift: the device's clock when
 * the wait opened plus the time since, so a clock corrected during the wait doesn't make them jump.
 */
@Composable
private fun ticking(active: Boolean): LongState {
    val clock = LocalClock.current
    val bootedAt = remember { clock.millis() - SystemClock.elapsedRealtime() }
    val now = remember { mutableLongStateOf(bootedAt + SystemClock.elapsedRealtime()) }
    LaunchedEffect(active) {
        while (active) {
            now.longValue = bootedAt + SystemClock.elapsedRealtime()
            delay(TICK_MILLIS)
        }
    }
    return now
}

/** Main's `useAnimatedProgress`: drifts from where the bar is when the work last moved, never backward unless the run restarted. */
@Composable
private fun driftedShare(
    share: Float,
    target: Float,
    activeMillis: Long?,
    following: Boolean,
    now: Long,
    since: Long?,
): Float {
    val drift =
        rememberSaveable(saver = Drift.Saver) {
            Drift(shown = share, base = share, startedAt = since ?: now, share = share, target = target, since = since)
        }
    if (share != drift.share || target != drift.target) {
        if (share < drift.share) drift.shown = share
        drift.base = maxOf(drift.shown, share)
        drift.startedAt = since ?: now
        drift.share = share
        drift.target = target
    }
    if (since != drift.since) {
        if (since != null) drift.startedAt = since
        drift.since = since
    }
    val ceiling = driftCeiling(share, target)
    val constant = (activeMillis?.takeIf { it > 0 } ?: DEFAULT_ESTIMATE_MILLIS) / 2.0
    val drifted =
        when {
            !following -> share
            drift.base >= ceiling -> drift.base
            else -> drift.base + (ceiling - drift.base) * (1 - exp(-(now - drift.startedAt).coerceAtLeast(0) / constant)).toFloat()
        }
    return (if (following) maxOf(drifted, share, drift.shown) else share).also { drift.shown = it }
}

/** How far the bar drifts while a step runs from [share] toward its end at [target]. */
internal fun driftCeiling(
    share: Float,
    target: Float,
): Float = minOf(share + (target - share) * RUNNING_PART_CAP, DRIFT_CAP)

/**
 * How much of each step's part [share] (0 to 1) of the whole bar fills, each step by its [statuses], so steps
 * running side by side fill in the order they finish: a done step's part is full, a pending one's empty, and
 * the running ones share what [share] reaches past the done ones. Before any step reports, the first one
 * holds the started share.
 */
internal fun phaseFills(
    share: Float,
    weights: List<Int>,
    statuses: List<PhaseStatus>,
): List<Float> {
    val reported = statuses.any { it != PhaseStatus.Pending }
    val started = statuses.mapIndexed { index, status -> if (index == 0 && !reported) PhaseStatus.Active else status }
    val sizes = weights.map { it.coerceAtLeast(0).toFloat() }
    if (share < 1f && statuses.all { it == PhaseStatus.Completed }) {
        val reached = share * sizes.sum()
        return sizes.mapIndexed { index, size ->
            if (size > 0f) ((reached - sizes.take(index).sum()) / size).coerceIn(0f, 1f) else 0f
        }
    }
    val done =
        sizes
            .zip(started)
            .filter { (_, status) -> status == PhaseStatus.Completed }
            .sumOf { it.first.toDouble() }
            .toFloat()
    val running =
        sizes
            .zip(started)
            .filter { (_, status) -> status.isRunning() }
            .sumOf { it.first.toDouble() }
            .toFloat()
    val runningFill = if (running == 0f) 0f else ((share.coerceIn(0f, 1f) * sizes.sum() - done) / running).coerceIn(0f, 1f)
    return started.map { status ->
        when {
            status == PhaseStatus.Completed -> 1f
            status.isRunning() -> runningFill
            else -> 0f
        }
    }
}

/** A failed step keeps what it reached, as a running one shows it. */
private fun PhaseStatus.isRunning() = this == PhaseStatus.Active || this == PhaseStatus.Failed

/** Not state: only the composition that reads it writes it. */
private class Drift(
    var shown: Float,
    var base: Float,
    var startedAt: Long,
    var share: Float,
    var target: Float,
    var since: Long?,
) {
    companion object {
        val Saver =
            listSaver<Drift, Number?>(
                save = { listOf(it.shown, it.base, it.startedAt, it.share, it.target, it.since) },
                restore = { Drift(it[0] as Float, it[1] as Float, it[2] as Long, it[3] as Float, it[4] as Float, it[5] as Long?) },
            )
    }
}

private const val TICK_MILLIS = 1000L
private const val TIME_STEP = 15L

/** Estimates are never the finish line: only the end of the work shows a full bar. */
private const val DRIFT_CAP = 0.97f

/** A running step's part fills at most this much of itself, so the bar never shows it done before the list does. */
private const val RUNNING_PART_CAP = 0.9f

private const val STARTED_SHARE = 0.08f
private const val DEFAULT_ESTIMATE_MILLIS = 30_000L
