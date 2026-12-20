package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.BoardColumns
import com.zoonk.api.models.BoardPlacement
import com.zoonk.api.models.BoardPlacementCardsInner.Accepts
import com.zoonk.api.models.PlayableLibraryStepActivityContentBoardFields.BoardPlacementValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentBoardFields.BoardRunValue
import com.zoonk.api.models.BoardRun as Fields
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentBoardValue as Board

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
        explain =
            ActivityExplain(shows = { !it.isCorrect && (it.content as Board).value.fields is BoardPlacementValue }) {
                val fields = (it.content as Board).value.fields as BoardPlacementValue
                PlacementCorrections(fields.value, it.answer.assignmentPairs.orEmpty())
            },
        practice =
            PracticeTool(
                read = { task, answer ->
                    when (val fields = (task.content as Board).value.fields) {
                        is BoardRunValue -> {
                            fields.value.readRun(answer)
                        }

                        is BoardPlacementValue -> {
                            val cards = fields.value.cards
                            val pairs = answer.assignmentPairs.orEmpty()
                            val placed = cards.indices.count { index -> stages.any { it.value == pairs["$index"] } }
                            PracticeReading(placed == cards.size && pairs.size == placed, (cards.size - placed).toDouble())
                        }
                    }
                },
                retry = { content, answer ->
                    val fields = ((content as Board).value.fields as? BoardRunValue)?.value
                    fields?.runFor(answer)?.switch(fields)?.answer()
                },
                title = {
                    val days = ((it.content as Board).value.fields as? BoardRunValue)?.value?.days?.toInt()
                    if (days == null) {
                        null
                    } else {
                        pluralStringResource(R.plurals.player_board_finished, days, days)
                    }
                },
            ),
    )

@Composable
private fun BoardActivity(props: ActivityProps) {
    when (val fields = (props.content as Board).value.fields) {
        is BoardRunValue -> RunBoard(props, fields.value)
        is BoardPlacementValue -> PlacementBoard(props, fields.value)
    }
}

private fun Fields.readRun(answer: ActivityAnswer?): PracticeReading {
    val run = runFor(answer) ?: Run(0, limits.high)
    val done = run.day == days
    val remaining = days * (if (run.previous == null) 2 else 1) - run.day
    val turn = if (done) null else PracticeTurn(R.string.player_board_advance, run.copy(day = run.day + 1).answer())
    return PracticeReading(done, remaining.toDouble(), turn)
}

@Composable
private fun RunBoard(
    props: ActivityProps,
    fields: Fields,
) {
    val run = fields.runFor(props.answer) ?: Run(0, fields.limits.high)
    val locale = currentLocale()
    val unlimited = stringResource(R.string.player_board_unlimited)
    if (props.isChecked) {
        val runs = listOfNotNull(run.previous, run.limit)
        val titles = runs.map { if (it == fields.cards.size.toLong()) unlimited else stringResource(R.string.player_board_limit, it) }
        val outcome: @Composable (Int, Modifier) -> Unit = { index, modifier ->
            val finished = fields.progress(fields.days, runs[index])
            val done = finished.indices.filter { finished[it] == 1.0 }
            Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(titles[index], color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                Text(formatNumber(done.size.toDouble(), locale), style = MaterialTheme.typography.displaySmall)
                Cards(fields, done, finished)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            HorizontalDivider()
            FitColumns(
                count = 2,
                gap = 12.dp,
                labels = fields.cards.map { it.label },
                headings = titles,
                cardInset = CARD_INSET,
            ) { stacked ->
                if (stacked) {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) { runs.indices.forEach { outcome(it, Modifier) } }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        runs.indices.forEach { outcome(it, Modifier.weight(1f)) }
                        if (run.previous == null) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
        return
    }
    val progress = fields.progress(run.day, run.limit)
    val groups =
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
            Columns(groups, fields.cards.map { it.label }, (fields.cards.size * 48 - 8).dp) { jobs -> Cards(fields, jobs, progress) }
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
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        jobs.forEach { index ->
            BoardCard(fields.cards[index].label, part = progress[index].toFloat())
        }
    }
}

private val stages = listOf(Accepts.WAITING, Accepts.ACTIVE, Accepts.DONE)
private val BoardColumns.names get() = mapOf(Accepts.WAITING to waiting, Accepts.ACTIVE to active, Accepts.DONE to done)

@Composable
private fun PlacementBoard(
    props: ActivityProps,
    fields: BoardPlacement,
) {
    val pairs = props.answer.assignmentPairs.orEmpty()
    val editable = !props.isLocked && !props.preview && !props.isChecked
    var picked by rememberWork<Int?>("picked", valid = { it == null || it in fields.cards.indices }) { mutableStateOf(null) }
    val current = picked?.takeIf { editable }
    val names = fields.columns.names
    val groups = stages.map { stage -> names.getValue(stage) to fields.cards.indices.filter { pairs["$it"] == stage.value } }
    val place: ((Int) -> Unit)? =
        current?.let { index ->
            { column: Int ->
                picked = null
                props.onAnswerChange(assignmentAnswer(pairs + ("$index" to stages[column].value)))
            }
        }
    val cards: @Composable (List<Int>) -> Unit = { indices ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            indices.forEach { index ->
                val card = fields.cards[index]
                val stage = pairs["$index"]
                BoardCard(
                    card.label,
                    state = card.state.takeIf { stage == null },
                    placed = stage != null,
                    correct = if (props.isChecked) card.accepts.any { it.value == stage } else null,
                    picked = index == current,
                    pick =
                        if (editable) {
                            { picked = if (picked == index) null else index }
                        } else {
                            null
                        },
                )
            }
        }
    }
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Columns(groups, fields.cards.map { it.label }, move = place, marked = true, cards = cards)
        if (current != null && "$current" in pairs) {
            Text(
                fields.cards[current].state,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        cards(fields.cards.indices.filter { "$it" !in pairs })
        if (props.showsDebrief) PlacementCorrections(fields, pairs)
    }
}

@Composable
private fun PlacementCorrections(
    fields: BoardPlacement,
    pairs: Map<String, String>,
) {
    val names = fields.columns.names
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        fields.cards.forEachIndexed { index, card ->
            if (card.accepts.none { it.value == pairs["$index"] }) {
                HorizontalDivider()
                val target = card.accepts.joinToString(" / ") { names.getValue(it) }
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("${card.label} → $target ") }
                        append(card.reason)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun Columns(
    groups: List<Pair<String, List<Int>>>,
    labels: List<String>,
    height: Dp? = null,
    move: ((Int) -> Unit)? = null,
    marked: Boolean = false,
    cards: @Composable (List<Int>) -> Unit,
) {
    val heading: @Composable (Int, Modifier) -> Unit = { index, modifier ->
        val (label, jobs) = groups[index]
        ColumnHeading(label, jobs.size, modifier, padded = height == null, move = move?.let { { it(index) } })
    }
    FitColumns(
        count = groups.size,
        gap = 8.dp,
        labels = labels,
        headings = groups.map { it.first },
        cardInset = if (marked) CARD_INSET + MARK else CARD_INSET,
        headingInset = if (height == null) CARD_INSET else 0.dp,
        countText = formatNumber(labels.size.toDouble(), currentLocale()),
    ) { stacked ->
        if (stacked) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                groups.forEachIndexed { index, (_, jobs) ->
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        heading(index, Modifier.fillMaxWidth())
                        HorizontalDivider()
                        cards(jobs)
                    }
                }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                    groups.indices.forEach { heading(it, Modifier.weight(1f)) }
                }
                HorizontalDivider()
                Row(Modifier.heightIn(min = height ?: 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    groups.forEach { (_, jobs) -> Column(Modifier.weight(1f)) { cards(jobs) } }
                }
            }
        }
    }
}

private val CARD_INSET = 16.dp
private val MARK = 20.dp
private val COUNT_GAP = 4.dp
private val SPACES = Regex("\\s+")

/** Columns sit side by side only while the board's widest word fits one, at the learner's text size. */
@Composable
private fun FitColumns(
    count: Int,
    gap: Dp,
    labels: List<String>,
    headings: List<String>,
    cardInset: Dp,
    headingInset: Dp = 0.dp,
    countText: String? = null,
    content: @Composable (stacked: Boolean) -> Unit,
) {
    val style = MaterialTheme.typography.bodyMedium
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val widest =
        remember(labels, headings, countText, style, density) {
            fun width(text: String) = measurer.measure(text, style, softWrap = false, maxLines = 1).size.width

            fun widestOf(texts: List<String>) = texts.flatMap { it.split(SPACES) }.filter { it.isNotEmpty() }.maxOfOrNull(::width) ?: 0
            with(density) {
                val reserved = countText?.let { width(it).toDp() + COUNT_GAP } ?: 0.dp
                widestOf(labels).toDp() to widestOf(headings).toDp() + reserved
            }
        }
    BoxWithConstraints {
        val column = (maxWidth - gap * (count - 1)) / count
        content(widest.first > column - cardInset || widest.second > column - headingInset)
    }
}

@Composable
private fun ColumnHeading(
    label: String,
    count: Int,
    modifier: Modifier,
    padded: Boolean,
    move: (() -> Unit)?,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val target =
        if (move == null) {
            Modifier
        } else {
            Modifier
                .background(MaterialTheme.zoonk.vizAccentSoft, shape)
                .dashedBorder(1.dp, MaterialTheme.zoonk.vizAccent, shape)
                .clickable(role = Role.Button, onClick = move)
        }
    val color = if (move == null) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    Row(
        modifier.then(target).then(if (padded) Modifier.heightIn(min = 44.dp).padding(horizontal = 8.dp) else Modifier),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, Modifier.weight(1f), color = color, style = MaterialTheme.typography.bodyMedium)
        Text(formatNumber(count.toDouble(), currentLocale()), style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun BoardCard(
    label: String,
    part: Float = 0f,
    state: String? = null,
    placed: Boolean = false,
    correct: Boolean? = null,
    picked: Boolean = false,
    pick: (() -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val result = correct?.let { stringResource(if (it) R.string.player_correction_right else R.string.player_language_incorrect) }
    val interaction = if (pick != null) Modifier.clickable(role = Role.Button, onClick = pick).semantics { selected = picked } else Modifier
    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = if (placed || pick != null) 44.dp else 40.dp)
            .background(colors.surfaceContainerHigh, shape)
            .then(if (picked) Modifier.border(2.dp, MaterialTheme.zoonk.vizAccent, shape) else Modifier)
            .then(interaction)
            .padding(horizontal = 8.dp, vertical = 6.dp)
            .semantics(mergeDescendants = true) {
                if (part > 0f && part < 1f) progressBarRangeInfo = ProgressBarRangeInfo(part, 0f..1f)
                if (result != null) stateDescription = result
            },
        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f, fill = false), style = MaterialTheme.typography.bodyMedium)
            if (correct != null) {
                ActivityResultMark(if (correct) AnswerResult.Right else AnswerResult.Wrong)
            } else if (placed) {
                Spacer(Modifier.size(16.dp))
            }
        }
        if (state != null) Text(state, style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceVariant)
        if (part > 0f && part < 1f) {
            Box(Modifier.fillMaxWidth().height(4.dp).background(colors.onSurfaceVariant.copy(alpha = 0.2f))) {
                Box(Modifier.fillMaxWidth(part).height(4.dp).background(colors.onSurface.copy(alpha = 0.7f)))
            }
        }
    }
}
