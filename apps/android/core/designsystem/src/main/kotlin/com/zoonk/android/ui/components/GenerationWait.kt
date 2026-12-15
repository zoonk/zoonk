package com.zoonk.android.ui.components

import android.os.SystemClock
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationPhase
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.PhaseProgress
import com.zoonk.android.data.PhaseStatus
import com.zoonk.android.data.StepPlace
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.progress
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlin.math.exp
import kotlin.random.Random

/**
 * Main's `GenerationWait`: the run's phases with their times, a bar that drifts toward the end of
 * the running phase (never full before the work is), and what went wrong with its way out.
 * [onRetry] is null when there's no way out to offer. A stopped run pauses at the phase it stopped in and draws the
 * ones it never reached dashed; with [retryInBar] the screen's bar offers its Try again, so the steps alone say where
 * it stopped, with no bar or notice.
 */
@Composable
fun GenerationWait(
    kind: GenerationKind,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    modifier: Modifier = Modifier,
    /** When the wait began ([System.currentTimeMillis]), so a screen that takes over another's wait goes on from its bar. */
    since: Long? = null,
    share: Float? = null,
    retryInBar: Boolean = false,
    focusRetry: Boolean = false,
    header: (@Composable ColumnScope.() -> Unit)? = null,
) {
    val progress = kind.progress(run)
    val following = run.status == GenerationRun.Status.Waiting || run.status == GenerationRun.Status.Following
    val now by ticking(following)
    val stopped = run.isStopped
    val stopsInBar = stopped && retryInBar

    Column(
        modifier = modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Row).fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        // The wait's progress toward its name; a failure stops it where it got to.
        val state =
            @Composable { stateModifier: Modifier ->
                WaitProgress(
                    modifier = stateModifier,
                    name = stringResource(kind.label),
                    share =
                        share
                            ?: driftedShare(
                                progress.share,
                                progress.target,
                                progress.activeMillis,
                                following,
                                now,
                                progress.activeSince ?: since,
                            ),
                    weights = progress.phases.map { it.phase.seconds },
                    statuses = progress.phases.map { it.status },
                )
            }
        if (header == null) {
            if (!stopsInBar) state(Modifier)
        } else if (stopsInBar) {
            Column(content = header)
        } else {
            // A header over the wait's state: the group's two rows, 16dp apart.
            Column(
                Modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Group, gap = HEADER_GAP),
                verticalArrangement = Arrangement.spacedBy(HEADER_GAP),
            ) {
                Column(Modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Row), content = header)
                state(Modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Row))
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            progress.phases.forEach { phase ->
                PhaseRow(
                    phase = phase,
                    stopped = stopped,
                    following = following,
                    elapsedMillis = elapsed(phase, following, now, run.clockOffsetMillis),
                    skillName = run.skillName.takeIf { kind.steps["buildSkillGraph"] == StepPlace.Phase(phase.phase.id) },
                )
            }
        }

        // Under the steps, as main's, so a failure moves none of them.
        run.failure
            .takeIf { run.status == GenerationRun.Status.Failed && !stopsInBar }
            ?.let { GenerationFailureNotice(it, onRetry, modifier = if (focusRetry) Modifier.focusOnShow() else Modifier) }
    }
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
            WholeWordsText(title, MaterialTheme.typography.headlineSmall, titleModifier.semantics { heading() })
            Text(description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
        CircularProgressIndicator(Modifier.size(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, strokeWidth = 2.dp)
    }
}

@Composable
fun rememberGenerationProgress(
    kind: GenerationKind,
    run: GenerationRun,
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
        progress.activeSince ?: opened,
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

    OutlinedCard(modifier = modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }) {
        Row(modifier = Modifier.padding(NOTICE_PADDING), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            val titleStyle = MaterialTheme.typography.titleSmall
            // Beside a title, its description and a button, the mark sits on the title's line, at the size of text.
            Box(Modifier.height(with(LocalDensity.current) { titleStyle.lineHeight.toDp() }), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(icon),
                    contentDescription = null,
                    modifier = Modifier.size(TEXT_ICON_SIZE * glyphScale()),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title ?: stringResource(titleRes), style = titleStyle)
                (description ?: descriptionRes?.let { stringResource(it) })?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
                if (onRetry != null) {
                    val label =
                        stringResource(
                            if (failure ==
                                GenerationFailure.Connection
                            ) {
                                R.string.generation_reconnect
                            } else {
                                R.string.generation_try_again
                            },
                        )
                    OutlinedButton(onClick = onRetry, modifier = Modifier.padding(top = 8.dp)) { Text(label) }
                }
            }
        }
    }
}

/** An icon beside text is the text's size (main's `size-4`). */
private val TEXT_ICON_SIZE = 16.dp

/** Main's `GenerationTimelineProgress`: a part per phase, as long as the phase usually takes, filling in order. */
@Composable
private fun WaitProgress(
    name: String,
    share: Float,
    weights: List<Int>,
    statuses: List<PhaseStatus>,
    modifier: Modifier = Modifier,
) {
    val shown by animateFloatAsState(share, label = "generation progress")
    val percent = formatPercent(shown.toDouble(), currentLocale())
    val fill = MaterialTheme.colorScheme.tertiary

    Row(
        modifier =
            modifier.clearAndSetSemantics {
                contentDescription = name
                progressBarRangeInfo = ProgressBarRangeInfo(shown, 0f..1f)
            },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        MeterParts(
            parts =
                phaseFills(
                    shown,
                    weights,
                    statuses,
                ).zip(weights) { part, weight -> MeterPart(MeterPart.Fill.Solid(fill, part), weight.toFloat()) },
            modifier = Modifier.weight(1f),
        )
        Text(
            text = percent,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium.withTabularFigures(),
        )
    }
}

@Composable
private fun PhaseRow(
    phase: PhaseProgress,
    stopped: Boolean,
    following: Boolean,
    elapsedMillis: Long?,
    skillName: String?,
) {
    val label = stringResource(phase.phase.label)
    val state =
        stringResource(
            when (phase.status) {
                PhaseStatus.Pending -> R.string.generation_phase_pending
                PhaseStatus.Active -> R.string.generation_phase_active
                PhaseStatus.Completed -> R.string.generation_phase_completed
                PhaseStatus.Failed -> R.string.generation_phase_failed
            },
        )
    val emphasized = phase.status == PhaseStatus.Active || phase.status == PhaseStatus.Failed

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        PhaseIndicator(phase.status, stopped)
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = label,
                // Said as its phase and state; the words stay readable to the layout capture.
                modifier =
                    Modifier.semantics {
                        contentDescription = label
                        stateDescription = state
                        liveRegion = LiveRegionMode.Polite
                    },
                color = if (emphasized) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = if (emphasized) FontWeight.Medium else null,
                style = MaterialTheme.typography.bodyMedium,
            )
            if (phase.status == PhaseStatus.Active && following) DetailLine(phase.phase, skillName)
        }
        if (elapsedMillis != null) {
            Text(
                text = formatClock(elapsedMillis),
                modifier = Modifier.semantics { hideFromAccessibility() },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.copy(lineHeight = MaterialTheme.typography.bodyMedium.lineHeight),
            )
        }
    }
}

@Composable
private fun PhaseIndicator(
    status: PhaseStatus,
    stopped: Boolean,
) {
    val box =
        with(LocalDensity.current) {
            MaterialTheme.typography.bodyMedium.lineHeight
                .toDp()
        }
    val ink = MaterialTheme.colorScheme.onSurface
    val faint = MaterialTheme.colorScheme.onSurface.copy(alpha = FAINT_ALPHA)

    // Every mark centers on one axis, the dots' and the icons' alike, so the list's marks line up down the column.
    Box(Modifier.size(box), contentAlignment = Alignment.CenterStart) {
        when (status) {
            PhaseStatus.Pending -> {
                Canvas(Modifier.size(box)) {
                    val dash = DASH.toPx()
                    drawCircle(
                        faint,
                        center =
                            androidx.compose.ui.geometry
                                .Offset(size.width * ICON_SHARE / 2, size.height / 2),
                        radius = size.minDimension * (if (stopped) NEVER_REACHED_SHARE else DOT_SHARE) / 2,
                        style =
                            Stroke(
                                1.dp.toPx(),
                                pathEffect = if (stopped) PathEffect.dashPathEffect(floatArrayOf(dash, dash)) else null,
                            ),
                    )
                }
            }

            PhaseStatus.Active -> {
                Canvas(Modifier.size(box)) {
                    drawCircle(
                        ink,
                        center =
                            androidx.compose.ui.geometry.Offset(
                                size.width * ICON_SHARE / 2,
                                size.height / 2,
                            ),
                        radius = size.minDimension * DOT_SHARE / 2,
                    )
                }
            }

            PhaseStatus.Completed -> {
                Icon(
                    painterResource(R.drawable.ic_check),
                    contentDescription = null,
                    modifier = Modifier.size(box * ICON_SHARE),
                    tint = MaterialTheme.colorScheme.tertiary,
                )
            }

            PhaseStatus.Failed -> {
                Icon(
                    painterResource(R.drawable.ic_pause_circle),
                    contentDescription = null,
                    modifier = Modifier.size(box * ICON_SHARE),
                    tint = MaterialTheme.zoonk.warningText,
                )
            }
        }
    }
}

/** A line of what the phase is doing, changing every few seconds and then cycling, or the newest skill it wrote. */
@Composable
private fun DetailLine(
    phase: GenerationPhase,
    skillName: String?,
) {
    var tick by remember(phase.id) { mutableIntStateOf(0) }
    LaunchedEffect(phase.id) {
        while (true) {
            delay(Random(tick).nextLong(DETAIL_MIN_MILLIS, DETAIL_MAX_MILLIS))
            tick++
        }
    }
    if (skillName != null) {
        Text(
            text = skillName,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodySmall,
        )
        return
    }
    val line = detailLine(phase, tick) ?: return
    Text(
        text = line,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
    )
}

@Composable
private fun detailLine(
    phase: GenerationPhase,
    tick: Int,
): String? {
    val lines = phase.lines.map { stringResource(it) }
    val numbered = phase.numbered
    val sequence =
        if (numbered == null) {
            lines
        } else {
            val review = stringResource(numbered.review)
            lines +
                (1..numbered.count).flatMap { number ->
                    val line = stringResource(numbered.line, number)
                    if (number % 2 == 0 && number < numbered.count) listOf(line, review) else listOf(line)
                }
        }
    if (tick < sequence.size) return sequence[tick]
    val loop = if (numbered != null) lines + stringResource(numbered.review) else lines
    return loop.takeIf { it.isNotEmpty() }?.let { it[(tick - sequence.size) % it.size] }
}

/**
 * The time each second while the run is followed, for the bar's drift and the running time: the device's clock when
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
 * holds the started share, so a run that fails there shows the fill its percent says.
 */
internal fun phaseFills(
    share: Float,
    weights: List<Int>,
    statuses: List<PhaseStatus>,
): List<Float> {
    val reported = statuses.any { it != PhaseStatus.Pending }
    val started = statuses.mapIndexed { index, status -> if (index == 0 && !reported) PhaseStatus.Active else status }
    val sizes = weights.map { it.coerceAtLeast(0).toFloat() }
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

private fun elapsed(
    phase: PhaseProgress,
    following: Boolean,
    now: Long,
    clockOffsetMillis: Long?,
): Long? {
    val startedAt = phase.startedAt ?: return null
    val endedAt = phase.endedAt
    return when {
        // A step done within a second has no time worth showing: "0:00" reads as a clock that never ran.
        phase.status == PhaseStatus.Completed && endedAt != null -> (endedAt - startedAt).takeIf { it >= TICK_MILLIS }

        phase.status == PhaseStatus.Active && following && clockOffsetMillis != null -> now - clockOffsetMillis - startedAt

        else -> null
    }?.coerceAtLeast(0)
}

private const val TICK_MILLIS = 1000L
private const val DETAIL_MIN_MILLIS = 2200L
private const val DETAIL_MAX_MILLIS = 3600L

/** Estimates are never the finish line: only the end of the work shows a full bar. */
private const val DRIFT_CAP = 0.97f

/** A running step's part fills at most this much of itself, so the bar never shows it done before the list does. */
private const val RUNNING_PART_CAP = 0.9f

private const val STARTED_SHARE = 0.08f
private const val DEFAULT_ESTIMATE_MILLIS = 30_000L
private const val FAINT_ALPHA = 0.35f

/** A step a stopped run never reached: a dashed ring nearly the check's size, so it reads as a place, not a dot. */
private const val NEVER_REACHED_SHARE = ICON_SHARE * 14f / 16f
private val DASH = 2.dp

private val HEADER_GAP = 16.dp
