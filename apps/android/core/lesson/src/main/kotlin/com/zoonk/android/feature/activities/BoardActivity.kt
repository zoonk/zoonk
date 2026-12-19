package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentBoardValue as Board
import com.zoonk.api.models.PlayableLibraryStepActivityContentBoardFields as Fields

private const val TICKS = 60L

internal fun Fields.progress(
    day: Long,
    limit: Long,
): List<Double> {
    val sizes = cards.map { it.work * TICKS }
    val remaining = sizes.toMutableList()
    repeat(day.toInt()) {
        val active = remaining.indices.filter { remaining[it] > 0 }.take(limit.toInt())
        for (index in active) {
            remaining[index] = (remaining[index] - capacity * TICKS / active.size).coerceAtLeast(0L)
        }
    }
    return sizes.mapIndexed { index, size -> (size - remaining[index]).toDouble() / size }
}

private data class Run(
    val day: Long,
    val limit: Long,
    val previous: Long? = null,
) {
    fun answer() =
        controlAnswer(
            buildMap {
                put("day", day.toDouble())
                put("limit", limit.toDouble())
                previous?.let { put("previous", it.toDouble()) }
            },
        )

    fun switch(fields: Fields): Run {
        if (day == 0L && previous != null) return Run(fields.days, previous)
        val other = if (limit == fields.limits.high) fields.limits.low else fields.limits.high
        return Run(0L, other, limit.takeIf { day == fields.days })
    }
}

private fun Fields.runFor(answer: ActivityAnswer?): Run? {
    if (answer == null) return Run(0, limits.high)
    val inputs = answer.controls ?: return null
    val day = inputs["day"] ?: return null
    val limit = inputs["limit"] ?: return null
    val previous = inputs["previous"]
    val allowed = listOf(limits.low.toDouble(), limits.high.toDouble())
    if (day !in 0.0..days.toDouble() || day.toLong().toDouble() != day || limit !in allowed) return null
    if (previous != null && (previous !in allowed || previous == limit)) return null
    if (inputs.size != (if (previous == null) 2 else 3)) return null
    return Run(day.toLong(), limit.toLong(), previous?.toLong())
}

val boardRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { BoardActivity(it) },
        practice =
            PracticeTool(
                preview = { true },
                read = { task, answer ->
                    val fields = (task.content as Board).value.fields
                    val run = fields.runFor(answer) ?: Run(0, fields.limits.high)
                    val done = run.day == fields.days
                    val remaining = fields.days * (if (run.previous == null) 2 else 1) - run.day
                    val turn = if (done) null else PracticeTurn(R.string.player_board_advance, run.copy(day = run.day + 1).answer())
                    PracticeReading(done, remaining.toDouble(), turn)
                },
                retry = { content, answer ->
                    val fields = (content as Board).value.fields
                    fields.runFor(answer)?.switch(fields)?.answer()
                },
                title = {
                    val days =
                        (it.content as Board)
                            .value.fields.days
                            .toInt()
                    pluralStringResource(R.plurals.player_board_finished, days, days)
                },
            ),
    )

@Composable
private fun BoardActivity(props: ActivityProps) {
    val fields = (props.content as Board).value.fields
    val run = fields.runFor(props.answer) ?: Run(0, fields.limits.high)
    val locale = currentLocale()
    val unlimited = stringResource(R.string.player_board_unlimited)
    if (props.isChecked) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            HorizontalDivider()
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOfNotNull(run.previous, run.limit).forEach { limit ->
                    val finished = fields.progress(fields.days, limit)
                    val done = finished.indices.filter { finished[it] == 1.0 }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        val title =
                            if (limit == fields.cards.size.toLong()) unlimited else stringResource(R.string.player_board_limit, limit)
                        Text(title, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                        Text(formatNumber(done.size.toDouble(), locale), style = MaterialTheme.typography.displaySmall)
                        Cards(fields, done, finished)
                    }
                }
                if (run.previous == null) Spacer(Modifier.weight(1f))
            }
        }
        return
    }
    val progress = fields.progress(run.day, run.limit)
    val stages =
        listOf(
            fields.columns.waiting to progress.indices.filter { progress[it] == 0.0 },
            fields.columns.active to progress.indices.filter { progress[it] > 0.0 && progress[it] < 1.0 },
            fields.columns.done to progress.indices.filter { progress[it] == 1.0 },
        )
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val style = MaterialTheme.typography.bodyMedium
            val muted = MaterialTheme.colorScheme.onSurfaceVariant
            if (!props.preview) Text(stringResource(R.string.player_board_day, run.day, fields.days), color = muted, style = style)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                stages.forEach { (label, jobs) ->
                    Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
                        Text(label, Modifier.weight(1f), color = muted, style = style)
                        Text(formatNumber(jobs.size.toDouble(), locale), style = style)
                    }
                }
            }
            HorizontalDivider()
            Row(Modifier.heightIn(min = (fields.cards.size * 48 - 8).dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                stages.forEach { (_, jobs) -> Column(Modifier.weight(1f)) { Cards(fields, jobs, progress) } }
            }
        }
        if (!props.preview) {
            val change = { props.onAnswerChange(run.switch(fields).answer()) }
            val enabled = !props.isLocked && (run.day == 0L || (run.day == fields.days && run.previous == null))
            val label = stringResource(R.string.player_board_cap, fields.columns.active)
            Column {
                HorizontalDivider()
                ActivityStepperRow(
                    label,
                    if (run.limit == fields.cards.size.toLong()) unlimited else formatNumber(run.limit.toDouble(), locale),
                    decrease = change.takeIf { enabled && run.limit == fields.limits.high },
                    increase = change.takeIf { enabled && run.limit == fields.limits.low },
                )
                HorizontalDivider()
            }
        }
    }
}

@Composable
private fun Cards(
    fields: Fields,
    jobs: List<Int>,
    progress: List<Double>,
) {
    val colors = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        jobs.forEach { index ->
            val part = progress[index].toFloat()
            Column(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 40.dp)
                    .background(colors.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))
                    .padding(horizontal = 8.dp, vertical = 6.dp)
                    .semantics(mergeDescendants = true) {
                        if (part > 0f && part < 1f) progressBarRangeInfo = ProgressBarRangeInfo(part, 0f..1f)
                    },
                verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
            ) {
                Text(fields.cards[index].label, style = MaterialTheme.typography.bodyMedium)
                if (part > 0f && part < 1f) {
                    Box(Modifier.fillMaxWidth().height(4.dp).background(colors.onSurfaceVariant.copy(alpha = 0.2f))) {
                        Box(Modifier.fillMaxWidth(part).height(4.dp).background(colors.onSurface.copy(alpha = 0.7f)))
                    }
                }
            }
        }
    }
}
