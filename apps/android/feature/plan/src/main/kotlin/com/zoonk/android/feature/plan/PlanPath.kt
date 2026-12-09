package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.today.FoldChevron
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanCourse
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseCheckpoint

/** Main's `PathSection`: the plan as one path, its phases with their chapters and challenges, and the goal as its flag. */
@Composable
internal fun PathSection(
    page: PlanPageState,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    alphabet: (@Composable () -> Unit)? = null,
    course: PlanCourse? = null,
) {
    val phases = page.plan.walkedPhases
    val place = findPlacePhase(phases)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_your_path))

        alphabet?.invoke()

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            phases.forEachIndexed { position, phase ->
                PhaseItem(page, phase, links, phaseRail(phase, place), RailEdge.Start.takeIf { position == 0 })
            }
            FinishItem(page, if (page.plan.state == Plan.State.FINISHED) RailState.Walked else RailState.Ahead)
            course?.let {
                ListDivider()
                ListRow(
                    headline = { Text(stringResource(R.string.plan_full_course)) },
                    onClick = { links.course(it.courseId.toString()) },
                    leading = { MarkIcon(R.drawable.ic_library) },
                )
            }
        }
    }
}

/** Main's `PendingRedoSection`: the lessons the learner asked to study again. */
@Composable
internal fun PendingRedoSection(page: PlanPageState) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_lessons_to_redo))

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            page.plan.pendingRedos.orEmpty().forEachIndexed { index, redo ->
                if (index > 0) ListDivider()
                ListRow(
                    chevronSpace = true,
                    headline = { Text(redo.lessonTitle) },
                    leading = {
                        Icon(
                            painterResource(R.drawable.ic_replay),
                            contentDescription = stringResource(R.string.tutor_deepen_redo),
                            modifier = Modifier.size(markSize()),
                            tint = MaterialTheme.colorScheme.onSurface,
                        )
                    },
                )
            }
        }
    }
}

/**
 * Main's `PhaseItem`: a phase that is one chapter opens that chapter, its challenge after it while the learner is in
 * it; any other phase folds open on its chapters, the one the learner is in open from the start.
 */
@Composable
private fun PhaseItem(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    rail: RailState,
    edge: RailEdge?,
) {
    val name = phaseName(phase)
    val own = phase.ownChapter(name)
    val current = phase.state == PlanPhase.State.CURRENT

    if (own != null) {
        val chapterId = own.chapterId.toString()
        val isNext = own.state == PlanPhaseChaptersInner.State.CURRENT
        val checkpoint = phase.checkpoint?.takeIf { current }
        Column {
            PhaseRow(
                phase,
                onClick = { links.chapter(chapterId) },
                highlighted = isNext,
                nextChapter = own.takeIf { isNext },
                rail = if (rail == RailState.Place && !isNext) RailState.Walked else rail,
                edge = edge,
            )
            checkpoint?.let { CheckpointRow(page, it, links, phaseRail = rail) }
        }
        return
    }

    // Keyed by whether it's the phase the learner is in, so one opened or shut by hand keeps it until the plan moves on.
    var expanded by rememberSaveable(phase.index, current) { mutableStateOf(current) }

    Column {
        PhaseRow(
            phase,
            onClick = { expanded = !expanded },
            expanded = expanded,
            byPlace = phase.isNamedLikeAChapter(name) && phase.state != PlanPhase.State.CURRENT,
            rail = if (rail == RailState.Place) RailState.Walked else rail,
            edge = edge,
        )
        if (expanded) PhaseChapters(page, phase, links, rail = rail)
    }
}

/** A phase's row on the path: its mark and what the learner can do by its end, else its name. */
@Composable
internal fun PhaseRow(
    phase: PlanPhase,
    onClick: (() -> Unit)? = null,
    highlighted: Boolean = false,
    expanded: Boolean? = null,
    byPlace: Boolean = false,
    nextChapter: PlanPhaseChaptersInner? = null,
    rail: RailState? = null,
    edge: RailEdge? = null,
) {
    val name = phaseRowName(phase, byPlace)
    val state = if (nextChapter != null) stringResource(R.string.plan_up_next_suffix) else phaseStateWords(phase.state)
    val color = if (phase.state == PlanPhase.State.DONE) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface

    ListRow(
        modifier = Modifier.rail(rail, edge, gap = railNode() / 2),
        headline = {
            Text(
                text = name,
                modifier = Modifier.semantics { contentDescription = name + state },
                color = color,
                fontWeight = FontWeight.SemiBold,
            )
        },
        onClick = onClick,
        highlighted = highlighted,
        expanded = expanded,
        leading = {
            if (nextChapter != null) ChapterMark(nextChapter, isNext = true) else PhaseNode(phase.state)
        },
        meta = nextChapter?.cells?.let { cells -> { ChapterCells(cells) } },
        // Main's PathRowBody gives its titles 9rem. Scale the base size before multiplying because Android scales text nonlinearly.
        headlineBasis = with(LocalDensity.current) { 16.sp.toDp() * 9 },
    )
}

/**
 * Main's `ChapterCells`: the chapter the learner is in, a cell per lesson: done, the next one outlined, the rest on the
 * track.
 */
@Composable
internal fun ChapterCells(cells: List<PlanPhaseChaptersInner.Cells>) {
    val done = cells.count { it == PlanPhaseChaptersInner.Cells.DONE || it == PlanPhaseChaptersInner.Cells.KNOWN }
    val spoken = lessonsDoneSpoken(done.toLong(), cells.size.toLong())
    val fill = MaterialTheme.colorScheme.tertiary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val size = CELL * glyphScale()

    FlowRow(
        Modifier.clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(CELL_GAP),
        verticalArrangement = Arrangement.spacedBy(CELL_GAP),
    ) {
        cells.forEach { cell ->
            Canvas(Modifier.size(size)) {
                val radius = CornerRadius(CELL_RADIUS.toPx())
                when (cell) {
                    PlanPhaseChaptersInner.Cells.DONE, PlanPhaseChaptersInner.Cells.KNOWN -> {
                        drawRoundRect(fill, cornerRadius = radius)
                    }

                    PlanPhaseChaptersInner.Cells.NEXT -> {
                        val stroke = 1.dp.toPx()
                        drawRoundRect(
                            fill,
                            topLeft =
                                androidx.compose.ui.geometry
                                    .Offset(stroke / 2, stroke / 2),
                            size =
                                androidx.compose.ui.geometry
                                    .Size(this.size.width - stroke, this.size.height - stroke),
                            cornerRadius = radius,
                            style = Stroke(stroke),
                        )
                    }

                    else -> {
                        drawRoundRect(track, cornerRadius = radius)
                    }
                }
            }
        }
    }
}

private val CELL = 8.dp
private val CELL_GAP = 3.dp
private val CELL_RADIUS = 2.dp

@Composable
internal fun ChapterMark(
    chapter: PlanPhaseChaptersInner,
    isNext: Boolean,
) {
    ChapterMark(
        isNext = isNext,
        done = chapter.state == PlanPhaseChaptersInner.State.DONE,
        skipped = chapter.isSkipped,
        writing = chapter.writing,
        lessonsDone = chapter.lessonsDone,
        lessonsTotal = chapter.lessonsTotal,
    )
}

/**
 * Main's `FoldRow` for the chapters a list leaves out: the fold arrow in the mark column, then the words. With [open]
 * it folds them away again, and TalkBack hears whether it's open.
 */
@Composable
internal fun MoreChaptersRow(
    text: String,
    open: Boolean = false,
    indent: Dp = 0.dp,
    rail: RailState? = null,
    onClick: () -> Unit,
) {
    val openWords = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)

    ListRow(
        modifier =
            Modifier.railLine(rail).semantics {
                stateDescription = openWords
                if (open) collapse { onClick().let { true } } else expand { onClick().let { true } }
            },
        headline = { Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant) },
        onClick = onClick,
        indent = indent,
        chevron = false,
        leading = { FoldChevron(open) },
    )
}

/** A chapter's mark wherever it's listed: next, part done as a ring, skipped, done or ahead. */
@Composable
internal fun ChapterMark(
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

/** Main's `JourneyChapters`: a phase's chapters around the learner's place, the rest behind a fold, and its challenge at the end. */
@Composable
internal fun PhaseChapters(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    rail: RailState? = null,
) {
    var showAll by rememberSaveable { mutableStateOf(false) }
    val rows = phase.chapters
    val window = chapterWindow(rows.map { it.state })
    val hidden = rows.size - (window.last - window.first + 1).coerceAtLeast(0)
    val shown = if (showAll) rows else rows.slice(window)
    val units = page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE

    Column {
        shown.forEach { chapter ->
            ChapterRow(chapter, links, indent = 0.dp, rail = rail)
            chapter.unitCall?.let { UnitCallRow(it, links, unitCallRail(rail, chapter.state)) }
        }
        if (hidden > 0) {
            MoreChaptersRow(
                text =
                    when {
                        showAll && units -> stringResource(R.string.plan_show_fewer_units)
                        showAll -> stringResource(R.string.plan_show_fewer_chapters)
                        units -> pluralStringResource(R.plurals.plan_more_units, hidden, hidden)
                        else -> pluralStringResource(R.plurals.plan_more_chapters, hidden, hidden)
                    },
                open = showAll,
                rail = rail.under(),
            ) { showAll = !showAll }
        }
        phase.checkpoint?.let { CheckpointRow(page, it, links, phaseRail = rail) }
    }
}

/** Main's `FoldedNames`: names a fold opens to, which open nothing themselves, as one quiet list of bullets hanging off the rows' title edge. */
@Composable
internal fun FoldedNames(
    names: List<String>,
    indent: Dp,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.typography.bodyMedium
    Column(
        modifier.fillMaxWidth().padding(
            start = indent + listRowWordsStart() - BULLET_WIDTH - BULLET_GAP,
            end = LIST_ITEM_INSET,
            bottom = 8.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
            names.forEach { name ->
                Row(horizontalArrangement = Arrangement.spacedBy(BULLET_GAP)) {
                    Text("•", Modifier.width(BULLET_WIDTH).clearAndSetSemantics {}, style = style)
                    Text(name, style = style)
                }
            }
        }
    }
}

private val BULLET_WIDTH = 8.dp
private val BULLET_GAP = 6.dp

/**
 * Main's `ChapterRow`: a far topic opens its sheet, a row of topics placement found known folds open on their names,
 * and any other chapter opens it. The chapter the learner is in shows its lessons as cells. Without [links] the row only
 * says what's there.
 */
@Composable
internal fun ChapterRow(
    chapter: PlanPhaseChaptersInner,
    links: PlanLinks?,
    indent: Dp,
    rail: RailState? = null,
) {
    val isNext = chapter.state == PlanPhaseChaptersInner.State.CURRENT
    val chapterId = chapter.chapterId?.toString()
    val skillId = chapter.skillId
    val title = chapterTitle(chapter)
    val node = rail != null && chapter.onRailNode(isNext)
    val known = chapter.skills.isNotEmpty() && links != null
    var open by rememberSaveable(chapter.skillId, chapter.title) { mutableStateOf(false) }

    Column {
        ListRow(
            modifier = Modifier.rail(chapterRail(rail, chapter.state), gap = if (node) chapterNodeGap() else railNode() / 2),
            headline = {
                Text(
                    text = title,
                    color = if (chapter.writing) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            },
            onClick =
                when {
                    links == null -> null
                    known -> ({ open = !open })
                    chapter.writing && skillId != null -> links.farTopic(FarTopic(skillId, title, chapter.lessonsTotal))
                    chapterId != null -> ({ links.chapter(chapterId) })
                    else -> null
                },
            expanded = open.takeIf { known },
            highlighted = isNext && links != null,
            indent = indent,
            leading = { ChapterRowMark(chapter, isNext, node) },
            meta = chapter.cells?.let { cells -> { ChapterCells(cells) } },
        )
        if (known && open) FoldedNames(chapter.skills, indent, Modifier.railLine(rail.under()))
    }
}

/** A chapter on the rail that its mark needn't say anything about: next, part done, skipped, being written or deeper. */
private fun PlanPhaseChaptersInner.onRailNode(isNext: Boolean): Boolean =
    !isNext && state != PlanPhaseChaptersInner.State.DONE && !writing && !deeper && lessonsDone == 0L && !isSkipped

/**
 * Main's `ChapterRowMark`: what a chapter's row says by its mark: being written (a spinner), more on an earlier topic
 * (the review mark), and on the rail ([node]) a dot for a chapter still ahead.
 */
@Composable
private fun ChapterRowMark(
    chapter: PlanPhaseChaptersInner,
    isNext: Boolean,
    node: Boolean,
) {
    val words = chapterLine(chapter)
    val spoken = Modifier.clearAndSetSemantics { words?.let { contentDescription = it } }
    when {
        chapter.writing && !isNext -> {
            Box(Modifier.size(markSize()).then(spoken), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    Modifier.size(railNode() * SPINNER_SHARE),
                    strokeWidth = 1.5.dp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        chapter.deeper && !isNext && chapter.state != PlanPhaseChaptersInner.State.DONE -> {
            Box(Modifier.size(markSize()).then(spoken), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(R.drawable.ic_replay),
                    contentDescription = null,
                    modifier = Modifier.size(railNode()),
                    tint = MaterialTheme.zoonk.kindReview,
                )
            }
        }

        node -> {
            ChapterNode()
        }

        else -> {
            Box(if (words != null) spoken else Modifier) { ChapterMark(chapter, isNext) }
        }
    }
}

private const val SPINNER_SHARE = 0.75f

/** Main's `PhaseCheckpointMark`: what ends a phase, a call for a language and the Trickster's face otherwise, wherever the plan shows it. */
@Composable
internal fun PhaseCheckpointMark(
    page: PlanPageState,
    modifier: Modifier,
) {
    if (page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE) {
        KindMark(LearnKind.Conversation, modifier)
    } else {
        Trickster(modifier, face = true)
    }
}

/** A phase's challenge by its one name: the Trickster, or a language plan's call. */
@Composable
internal fun challengeName(page: PlanPageState): String =
    stringResource(if (page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE) R.string.session_block_call else R.string.checkpoint_trickster)

/**
 * Main's `CheckpointRow`: the challenge that ends a phase, "Won" once it is. It's the learner's place once the phase's
 * lessons are done, and starts from here.
 */
@Composable
internal fun CheckpointRow(
    page: PlanPageState,
    checkpoint: PlanPhaseCheckpoint,
    links: PlanLinks,
    phaseRail: RailState?,
) {
    val done = checkpoint.state == PlanPhaseCheckpoint.State.DONE
    val isPlace = phaseRail == RailState.Place && checkpoint.startable == true
    val rail =
        when {
            phaseRail == null -> null
            done -> RailState.Walked
            phaseRail == RailState.Place && !isPlace -> RailState.Ahead
            else -> phaseRail
        }
    val planItemId = checkpoint.planItemId?.toString()
    val name = challengeName(page)
    val spoken = if (isPlace) name + stringResource(R.string.plan_up_next_suffix) else name

    ListRow(
        modifier = Modifier.rail(rail),
        highlighted = isPlace,
        chevronSpace = true,
        headline = {
            Text(
                text = name,
                modifier = Modifier.semantics { contentDescription = spoken },
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
        },
        onClick = planItemId?.let { { links.challenge(it) } },
        leading = { PhaseCheckpointMark(page, Modifier.size(rowMarkSize())) },
        meta = if (done) ({ TrailingText(stringResource(R.string.plan_challenge_won)) }) else null,
    )
}

/** Main's `FinishItem`: the goal at the path's end, behind its flag. */
@Composable
internal fun FinishItem(
    page: PlanPageState,
    rail: RailState,
) {
    ListRow(
        modifier = Modifier.rail(rail, RailEdge.End),
        headline = { Text(page.goal.displayName, fontWeight = FontWeight.SemiBold) },
        leading = { MarkIcon(R.drawable.ic_flag) },
    )
}

internal val SHEET_MARGIN = 24.dp

@Composable
internal fun MetaLine(
    text: String,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Text(text = text, style = MaterialTheme.typography.bodyMedium, color = color)
}

/** Main's `ListRowTrailing` on a Plan row: words in the text face. */
@Composable
internal fun TrailingText(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
    )
}
