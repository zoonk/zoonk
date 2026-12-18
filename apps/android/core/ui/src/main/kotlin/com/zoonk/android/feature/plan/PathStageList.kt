package com.zoonk.android.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.stopKindName
import com.zoonk.android.feature.session.unitCallName
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.layoutHolds
import com.zoonk.android.ui.components.layoutNoWords
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.components.studyTrackColor
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ChapterCloser
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathCloser
import com.zoonk.api.models.PathStageEnd
import com.zoonk.api.models.PathUnitCall
import com.zoonk.api.models.PlanPathStage

/** Where a list of the path's stages opens its rows; with none (a plan just revealed) a row opens nothing. */
@Stable
interface PathListLinks {
    /** What a press on the chapter's row opens, or null when it opens nothing. */
    fun chapter(chapter: PathChapter): (() -> Unit)?

    /** The Trickster's fight, by its plan item. */
    fun challenge(planItemId: String)

    /** A unit's call held by a study day: its setup, in that day's session. */
    fun call(
        blockId: String,
        sessionId: String,
    )
}

/**
 * Main's `PathStageList`: the path's stages as the Plan draws them, finished runs folded where they sit, the learner's stage
 * open on its chapters and closers, the next two, then the rest behind their count. [finish] ends it with the goal's flag.
 */
@Composable
fun PathStageList(
    stages: List<PlanPathStage>,
    links: PathListLinks?,
    modifier: Modifier = Modifier,
    finish: String? = null,
) {
    Column(modifier.dividedRows()) {
        listPathStageRows(stages, PlanPathStage::over).forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            StageRowItem(row, links)
        }
        finish?.let { name ->
            if (stages.isNotEmpty()) ListDivider()
            ListRow(headline = { Text(name) }, leading = { MarkColumn { MarkIcon(R.drawable.ic_flag) } }, leadingIsGlyph = false)
        }
    }
}

@Composable
private fun StageRowItem(
    row: PathStageRow<PlanPathStage>,
    links: PathListLinks?,
) {
    when (row) {
        is PathStageRow.Stage -> {
            StageItem(row.stage, links)
        }

        is PathStageRow.Finished -> {
            PathStagesFold(stagesName(row.stages.first().number, row.stages.last().number), over = row.over) {
                row.stages.forEachIndexed { index, stage ->
                    if (index > 0) ListDivider()
                    StageItem(stage, links)
                }
            }
        }

        is PathStageRow.Far -> {
            PathStagesFold(pluralStringResource(R.plurals.plan_more_stages, row.stages.size, row.stages.size), over = null) {
                foldFinishedStages(row.stages, PlanPathStage::over).forEachIndexed { index, farRow ->
                    if (index > 0) ListDivider()
                    StageRowItem(farRow, links)
                }
            }
        }
    }
}

/** A stage's row; the one the learner is in starts open on its chapters, and a far stage that came without them opens nothing. */
@Composable
private fun StageItem(
    stage: PlanPathStage,
    links: PathListLinks?,
) {
    val current = stage.state == PlanPathStage.State.CURRENT
    // Keyed by whether it's the stage the learner is in, so one opened or shut by hand keeps it until the plan moves on.
    var open by rememberSaveable(stage.number, current) { mutableStateOf(current) }
    val opens = stage.chapters.isNotEmpty()

    Column(Modifier.layoutHolds()) {
        PathStageRowContent(
            stage.number,
            stage.state,
            value = stageValue(stage),
            lessonsDone = stage.lessonsDone,
            known = stage.over == StageOver.Known,
            onClick = if (opens) ({ open = !open }) else null,
            expanded = open.takeIf { opens },
            chevronSpace = !opens,
        )
        if (opens && open) {
            ListDivider()
            StageChapters(stage, links)
        }
    }
}

@Composable
private fun stageValue(stage: PlanPathStage): String =
    if (stage.state == PlanPathStage.State.CURRENT) {
        stageCount(stage.lessonsDone.toInt(), stage.lessonsTotal.toInt())
    } else {
        lessonCount(stage.lessonsTotal.toInt())
    }

/**
 * Main's `PathStageRowContent`: where a stage stands as the mark a lesson's row has (done, [known], where the learner is, ahead),
 * its name, and its lessons as [value] ("5 of 12" where the learner is). With no [state] of its own to show (a shared
 * plan nobody has walked, or over the lesson a test starts the learner on, whose row shows it), it has no mark and its name
 * starts on the column's edge, its rows one level under it ([nestedRowsIndent]). One that opens nothing among stages that do
 * keeps their arrow's slot ([chevronSpace]), so its count ends where theirs do. The reveal, the placement result and a
 * shared plan draw the same row.
 */
@Composable
fun PathStageRowContent(
    number: Long,
    state: PlanPathStage.State?,
    value: String?,
    modifier: Modifier = Modifier,
    lessonsDone: Long = 0,
    known: Boolean = false,
    onClick: (() -> Unit)? = null,
    expanded: Boolean? = null,
    chevronSpace: Boolean = false,
) {
    val name = stageName(number)
    val spoken =
        when {
            known -> stringResource(R.string.plan_skipped_suffix)
            state == PlanPathStage.State.CURRENT -> stringResource(R.string.plan_you_are_here_suffix)
            state == PlanPathStage.State.DONE -> stringResource(R.string.plan_done_suffix)
            lessonsDone > 0 -> stringResource(R.string.plan_in_progress_suffix)
            else -> ""
        }
    ListRow(
        modifier = modifier,
        headline = {
            Text(
                name,
                Modifier.semantics { contentDescription = name + spoken },
                color =
                    if (state ==
                        PlanPathStage.State.DONE
                    ) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
            )
        },
        onClick = onClick,
        expanded = expanded,
        chevronSpace = chevronSpace,
        leadingIsGlyph = false,
        leading =
            state?.let {
                {
                    MarkColumn {
                        when {
                            known -> StatusMark(MarkStatus.Skipped)
                            it == PlanPathStage.State.DONE -> DoneMark()
                            it == PlanPathStage.State.CURRENT -> StatusMark(MarkStatus.Next)
                            else -> StatusMark(MarkStatus.Todo)
                        }
                    }
                }
            },
        meta = value?.let { { Text(it) } },
    )
}

@Composable
private fun StageOverMark(over: StageOver?) {
    when (over) {
        StageOver.Done -> {
            DoneMark()
        }

        StageOver.Known -> {
            StatusMark(MarkStatus.Skipped)
        }

        null -> {}
    }
}

/** A stage's mark, a fold's check or the goal's flag share this column; a row with none in a list of marked rows keeps it. */
@Composable
private fun MarkColumn(content: @Composable () -> Unit) {
    Box(Modifier.width(MARK_COLUMN), contentAlignment = Alignment.Center) { content() }
}

/**
 * Main's fold row of stages: "Stages 1–3" behind the mark of how they're [over], or the far stages behind their count. Open, a finished run's
 * stages carry their own checks, so the fold's would count one more; its label stays where it was. In a list with no
 * marks ([markColumn] off), its label starts on the column's edge.
 */
@Composable
fun PathStagesFold(
    label: String,
    over: StageOver?,
    markColumn: Boolean = true,
    content: @Composable () -> Unit,
) {
    var open by rememberSaveable(label) { mutableStateOf(false) }
    val spoken =
        when (over) {
            StageOver.Done -> label + stringResource(R.string.plan_done_suffix)
            StageOver.Known -> label + stringResource(R.string.plan_skipped_suffix)
            null -> label
        }
    Column(Modifier.layoutHolds()) {
        ListRow(
            headline = {
                Text(
                    label,
                    Modifier.clearAndSetSemantics { contentDescription = spoken },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
            onClick = { open = !open },
            expanded = open,
            leadingIsGlyph = false,
            leading = if (markColumn) ({ MarkColumn { if (!open) StageOverMark(over) } }) else null,
        )
        if (open) {
            ListDivider()
            Column(Modifier.dividedRows()) { content() }
        }
    }
}

/** Main's `JourneyChapters`: a stage's chapters in path order, each followed by what closes its blocks, then what ends the stage. */
@Composable
private fun StageChapters(
    stage: PlanPathStage,
    links: PathListLinks?,
) {
    val end = stage.end
    // A unit's call ends the stage on its unit's row, when there is one.
    val endsOnUnit = end?.kind == PathStageEnd.Kind.CALL && stage.chapters.any { it.unitCall != null }
    val rows =
        buildList<Pair<Boolean, @Composable () -> Unit>> {
            stage.chapters.forEach { chapter ->
                add((chapter.state == PathChapter.State.CURRENT) to { PathChapterRow(chapter, links) })
                val closers = chapter.closers.filter { chapter.unitCall == null || it.kind != PathCloser.Kind.CALL }
                closers.firstOrNull()?.let { first ->
                    add(false to { CloserRow(first.kind.closer, closersState(closers.map { it.state.closer }), indent = ROWS_INDENT) })
                }
                chapter.unitCall?.let { call -> add(false to { UnitCallRow(call, links, indent = ROWS_INDENT) }) }
            }
            if (end != null && !endsOnUnit) add(false to { StageEndRow(end, links) })
        }
    Column(Modifier.dividedRows()) {
        rows.forEachIndexed { index, (highlighted, row) ->
            if (index > 0) ListDivider(Modifier.padding(start = ROWS_INDENT), besideHighlight = highlighted || rows[index - 1].first)
            row()
        }
    }
}

/** Main's `ChapterRow`: where the learner is, highlighted with its cells; ahead, how many lessons; an exam's subject as its chip. */
@Composable
private fun PathChapterRow(
    chapter: PathChapter,
    links: PathListLinks?,
) {
    val current = chapter.state == PathChapter.State.CURRENT
    val done = chapter.state == PathChapter.State.DONE
    val known = chapter.skills.isNotEmpty() && links != null
    var open by rememberSaveable(chapter.key) { mutableStateOf(false) }
    val pending = chapter.writing && !chapter.far && chapter.chapterId == null
    val title = chapterTitle(chapter)
    val notReady = if (pending) stringResource(R.string.plan_outside_not_ready) else null
    // An exam's subject chip takes the cells' place, so its row says it in words.
    val notReadyLine = notReady?.takeIf { chapter.subject != null }
    val spokenNotReady = notReady?.takeIf { chapter.subject == null }

    Column(Modifier.layoutHolds()) {
        ListRow(
            headline = {
                Text(
                    title,
                    if (spokenNotReady != null) Modifier.semantics { contentDescription = "$title, $spokenNotReady" } else Modifier,
                    color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
            },
            onClick = if (known) ({ open = !open }) else links?.chapter(chapter),
            expanded = open.takeIf { known },
            chevron = false,
            highlighted = current,
            indent = ROWS_INDENT,
            supporting = notReadyLine?.let { { Text(it) } },
            leading = { PathChapterMark(chapter, current) },
            meta = chapterValue(chapter),
        )
        if (known && open) FoldedNames(chapter.skills, ROWS_INDENT)
    }
}

@Composable
private fun chapterValue(chapter: PathChapter): (@Composable () -> Unit)? {
    val subject = chapter.subject
    val cells = chapter.cells
    return when {
        subject != null -> ({ Eyebrow(subject) })
        cells != null -> ({ ChapterCells(cells) })
        chapter.state == PathChapter.State.DONE || chapter.writing -> null
        chapter.lessonsDone > 0 -> stageCount(chapter.lessonsDone.toInt(), chapter.lessonsTotal.toInt()).let { { Text(it) } }
        else -> lessonCount(chapter.lessonsTotal.toInt()).let { { Text(it) } }
    }
}

@Composable
private fun PathChapterMark(
    chapter: PathChapter,
    current: Boolean,
) {
    val words = chapterLine(chapter)
    Box(if (words != null) Modifier.layoutNoWords().clearAndSetSemantics { contentDescription = words } else Modifier) {
        ChapterMark(
            isNext = current,
            done = chapter.state == PathChapter.State.DONE,
            skipped = chapter.isSkipped,
            writing = chapter.writing,
            lessonsDone = chapter.lessonsDone,
            lessonsTotal = chapter.lessonsTotal,
        )
    }
}

/**
 * Main's `ChapterCells`: the current chapter's lessons in this stage, done in blue, the next one outlined, the rest ahead,
 * one not written yet dashed.
 */
@Composable
fun ChapterCells(cells: List<PathChapter.Cells>) {
    val done = cells.count { it == PathChapter.Cells.DONE || it == PathChapter.Cells.KNOWN }
    val spoken = lessonsDoneSpoken(done.toLong(), cells.size.toLong())
    val success = MaterialTheme.colorScheme.tertiary
    val track = studyTrackColor()
    val unwritten = MaterialTheme.colorScheme.onSurfaceVariant
    val shape = RoundedCornerShape(2.dp)
    Row(Modifier.layoutNoWords().clearAndSetSemantics { contentDescription = spoken }, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        cells.forEach { cell ->
            val box = Modifier.size(8.dp)
            when (cell) {
                PathChapter.Cells.DONE, PathChapter.Cells.KNOWN -> Box(box.background(success, shape))
                PathChapter.Cells.NEXT -> Box(box.border(1.5.dp, success, shape))
                PathChapter.Cells.WRITING -> Box(box.drawBehind { drawDashedCell(unwritten) })
                else -> Box(box.background(track, shape))
            }
        }
    }
}

private fun DrawScope.drawDashedCell(color: Color) {
    val width = 1.dp.toPx()
    drawRoundRect(
        color = color,
        topLeft = Offset(width / 2, width / 2),
        size = Size(size.width - width, size.height - width),
        cornerRadius = CornerRadius(2.dp.toPx()),
        style = Stroke(width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 1.5.dp.toPx()))),
    )
}

/** A chapter's mark wherever it's listed: next, part done as a ring, known, done or ahead. */
@Composable
fun ChapterMark(
    isNext: Boolean,
    done: Boolean,
    skipped: Boolean,
    writing: Boolean,
    lessonsDone: Long,
    lessonsTotal: Long,
) {
    when {
        isNext -> {
            StatusMark(MarkStatus.Next, contentDescription = stringResource(R.string.plan_up_next))
        }

        !done && !writing && lessonsDone > 0 && lessonsTotal > 0 -> {
            ProgressMark(lessonsDone.toFloat() / lessonsTotal, contentDescription = lessonsDoneSpoken(lessonsDone, lessonsTotal))
        }

        done && skipped -> {
            StatusMark(MarkStatus.Skipped, contentDescription = stringResource(R.string.plan_skipped))
        }

        done -> {
            StatusMark(MarkStatus.Done, contentDescription = stringResource(R.string.plan_done))
        }

        else -> {
            StatusMark(MarkStatus.Todo)
        }
    }
}

/** What closes a run of lessons on the path: a practice, a unit's call or the Trickster's fight. */
enum class CloserKind { Practice, Call, Trickster }

enum class CloserState { Todo, Done, Skipped }

val PathCloser.Kind.closer: CloserKind
    get() =
        when (this) {
            PathCloser.Kind.TRICKSTER -> CloserKind.Trickster
            PathCloser.Kind.CALL -> CloserKind.Call
            else -> CloserKind.Practice
        }

val PathCloser.State.closer: CloserState
    get() =
        when (this) {
            PathCloser.State.DONE -> CloserState.Done
            PathCloser.State.SKIPPED -> CloserState.Skipped
            else -> CloserState.Todo
        }

val ChapterCloser.Kind.closer: CloserKind get() = if (this == ChapterCloser.Kind.TRICKSTER) CloserKind.Trickster else CloserKind.Practice

val ChapterCloser.State.closer: CloserState
    get() =
        when (this) {
            ChapterCloser.State.DONE -> CloserState.Done
            ChapterCloser.State.SKIPPED -> CloserState.Skipped
            else -> CloserState.Todo
        }

/** Done once every one is, passed over once every one is over and one was skipped. */
fun closersState(states: List<CloserState>): CloserState =
    when {
        states.all { it == CloserState.Done } -> CloserState.Done
        states.none { it == CloserState.Todo } -> CloserState.Skipped
        else -> CloserState.Todo
    }

/**
 * Main's `CloserRowContent`: a closer's row on a list of the path, the Plan's and a chapter's page alike: its kind's mark, a
 * check once it's done or a hollow ring once it's passed over, and its name.
 */
@Composable
fun CloserRow(
    kind: CloserKind,
    state: CloserState,
    modifier: Modifier = Modifier,
    indent: Dp = 0.dp,
    onClick: (() -> Unit)? = null,
) {
    // A fight the learner lost or put off is still theirs to win, so it reads as one not yet tried.
    val shown = if (kind == CloserKind.Trickster && state == CloserState.Skipped) CloserState.Todo else state
    val name =
        stopKindName(
            when (kind) {
                CloserKind.Practice -> StopKind.Practice
                CloserKind.Call -> StopKind.Call
                CloserKind.Trickster -> StopKind.Trickster
            },
        )
    ListRow(
        modifier = modifier,
        headline = {
            Text(
                name,
                color = if (shown == CloserState.Done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
        },
        onClick = onClick,
        chevron = false,
        indent = indent,
        stateDescription =
            when (shown) {
                CloserState.Done -> stringResource(R.string.plan_done)
                CloserState.Skipped -> stringResource(R.string.plan_skipped)
                CloserState.Todo -> null
            },
        leading = {
            when {
                shown == CloserState.Done -> DoneMark()
                shown == CloserState.Skipped -> StatusMark(MarkStatus.SkippedBlock)
                kind == CloserKind.Trickster -> Trickster(Modifier.size(rowMarkSize()), face = true)
                kind == CloserKind.Call -> KindMark(LearnKind.Conversation)
                else -> KindMark(LearnKind.Practice)
            }
        },
    )
}

/** What ends a stage; the Trickster's fight opens its intro, so it can be played any time. */
@Composable
private fun StageEndRow(
    end: PathStageEnd,
    links: PathListLinks?,
) {
    val kind =
        when (end.kind) {
            PathStageEnd.Kind.TRICKSTER -> CloserKind.Trickster
            PathStageEnd.Kind.CALL -> CloserKind.Call
            else -> CloserKind.Practice
        }
    val state =
        when (end.state) {
            PathStageEnd.State.DONE -> CloserState.Done
            PathStageEnd.State.SKIPPED -> CloserState.Skipped
            else -> CloserState.Todo
        }
    val planItemId = end.planItemId?.toString()
    CloserRow(
        kind,
        state,
        indent = ROWS_INDENT,
        onClick = if (links != null && planItemId != null && kind == CloserKind.Trickster) ({ links.challenge(planItemId) }) else null,
    )
}

private val MARK_COLUMN = 24.dp

/** A stage's rows sit under its title, so their marks line up with the stage's name. */
val ROWS_INDENT = 36.dp

/** Main's `nested-rows`: under a stage with no mark, whose name starts on the column's edge, its rows sit one level in. */
@Composable
fun nestedRowsIndent(): Dp = listRowWordsStart() - LIST_ITEM_INSET

/**
 * Main's `UnitCallRow`: a unit's call, right after its unit. It opens its setup only while a day holds it, and otherwise it only says it's there.
 */
@Composable
fun UnitCallRow(
    call: PathUnitCall,
    links: PathListLinks?,
    indent: Dp = 0.dp,
) {
    val todo = call.state == PathUnitCall.State.TODO
    val block = call.block?.takeIf { todo && links != null }
    val name = unitCallName(call.characterName, call.scenarioTitle)
    val ink = if (!todo) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    ListRow(
        indent = indent,
        headline = {
            Text(
                buildAnnotatedString {
                    append(name.title)
                    name.situation?.let {
                        withStyle(SpanStyle(color = quiet)) { append("$FACT_SEPARATOR$it") }
                    }
                },
                color = ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        },
        stateDescription =
            when (call.state) {
                PathUnitCall.State.DONE -> stringResource(R.string.plan_done)
                PathUnitCall.State.SKIPPED -> stringResource(R.string.plan_skipped)
                else -> null
            },
        leading = { UnitCallMark(call.state) },
        meta =
            if (todo) {
                {
                    Text(
                        formatMinutes(call.minutes.toInt(), currentLocale()),
                        color = quiet,
                        style = MaterialTheme.zoonkType.data,
                        maxLines = 1,
                    )
                }
            } else {
                null
            },
        onClick = block?.let { { links?.call(it.blockId.toString(), it.sessionId.toString()) } },
        chevron = false,
    )
}

@Composable
private fun UnitCallMark(state: PathUnitCall.State) {
    when (state) {
        PathUnitCall.State.DONE -> DoneMark()
        PathUnitCall.State.SKIPPED -> StatusMark(MarkStatus.SkippedBlock)
        else -> KindMark(LearnKind.Conversation)
    }
}
