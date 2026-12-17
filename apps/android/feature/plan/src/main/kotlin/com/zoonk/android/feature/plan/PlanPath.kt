package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.session.toNextLevel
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
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathStageEnd
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanCourse
import com.zoonk.api.models.PlanPathStage

/** Main's `PathSection`: the plan as one path, its stages with their chapters and what ends them, and the goal as its flag. */
@Composable
internal fun PathSection(
    page: PlanPageState,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    alphabet: (@Composable () -> Unit)? = null,
    course: PlanCourse? = null,
) {
    val offered =
        page.plan.next
            ?.toNextLevel()
            ?.courses
            .orEmpty()
    val stages = page.plan.stages
    val place = findPlaceStage(stages)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_your_path))

        alphabet?.invoke()

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            stages.forEachIndexed { position, stage ->
                StageItem(page, stage, links, stageRail(stage, place), RailEdge.Start.takeIf { position == 0 })
            }
            FinishItem(page, if (page.plan.state == Plan.State.FINISHED) RailState.Walked else RailState.Ahead)
            if (course != null && offered.none { it.courseId == course.courseId }) {
                ListDivider()
                ListRow(
                    headline = { Text(stringResource(R.string.plan_full_course)) },
                    onClick = { links.course(course.courseId.toString()) },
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

/** Main's `StageItem`: a stage folds open on its chapters, the one the learner is in open from the start. */
@Composable
private fun StageItem(
    page: PlanPageState,
    stage: PlanPathStage,
    links: PlanLinks,
    rail: RailState,
    edge: RailEdge?,
) {
    val current = stage.state == PlanPathStage.State.CURRENT
    // Keyed by whether it's the stage the learner is in, so one opened or shut by hand keeps it until the plan moves on.
    var expanded by rememberSaveable(stage.number, current) { mutableStateOf(current) }

    Column {
        StageRow(
            stage,
            onClick = { expanded = !expanded },
            expanded = expanded,
            rail = if (rail == RailState.Place) RailState.Walked else rail,
            edge = edge,
        )
        if (expanded) StageChapters(page, stage, links, rail = rail)
    }
}

/** A stage's row on the path: its mark and its number. */
@Composable
internal fun StageRow(
    stage: PlanPathStage,
    onClick: (() -> Unit)? = null,
    expanded: Boolean? = null,
    rail: RailState? = null,
    edge: RailEdge? = null,
) {
    val name = stageName(stage.number)
    val state = stageStateWords(stage)
    val color =
        if (stage.state ==
            PlanPathStage.State.DONE
        ) {
            MaterialTheme.colorScheme.onSurfaceVariant
        } else {
            MaterialTheme.colorScheme.onSurface
        }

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
        expanded = expanded,
        leading = { PlanStageNode(stage.progress) },
    )
}

/** What TalkBack hears after a stage's name: the learner's place, or its mark ([progress]). */
@Composable
private fun stageStateWords(stage: PlanPathStage): String =
    when {
        stage.state == PlanPathStage.State.CURRENT -> stringResource(R.string.plan_you_are_here_suffix)
        stage.progress == PlanStageProgress.Finished -> stringResource(R.string.plan_done_suffix)
        stage.progress == PlanStageProgress.Started -> stringResource(R.string.plan_in_progress_suffix)
        else -> ""
    }

/** Main's `ChapterCells`: the chapter the learner is in, as its lessons done, like 1/4. */
@Composable
internal fun ChapterCells(cells: List<PathChapter.Cells>) {
    val done = cells.count { it == PathChapter.Cells.DONE || it == PathChapter.Cells.KNOWN }
    val spoken = lessonsDoneSpoken(done.toLong(), cells.size.toLong())
    Text(
        "$done/${cells.size}",
        Modifier.clearAndSetSemantics { contentDescription = spoken },
        style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
    )
}

@Composable
internal fun ChapterMark(
    chapter: PathChapter,
    isNext: Boolean,
) {
    ChapterMark(
        isNext = isNext,
        done = chapter.state == PathChapter.State.DONE,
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
        leading = { if (rail == null) FoldChevron(open) else Box(Modifier.size(rowMarkSize())) },
        meta = if (rail != null) ({ FoldChevron(open) }) else null,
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

/** Main's `JourneyChapters`: a stage's chapters around the learner's place, the rest behind a fold, and what ends it. */
@Composable
internal fun StageChapters(
    page: PlanPageState,
    stage: PlanPathStage,
    links: PlanLinks,
    rail: RailState? = null,
) {
    var showAll by rememberSaveable { mutableStateOf(false) }
    val rows = stage.chapters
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
        // A unit's call is the row under its unit already.
        stage.end?.takeIf { it.kind != PathStageEnd.Kind.CALL }?.let { StageEndRow(stage, it, links, stageRail = rail) }
    }
}

/**
 * Main's `ChapterRow`: a far topic opens its sheet, a row of topics placement found known folds open on their names,
 * and any other chapter opens it. The chapter the learner is in shows its lessons as cells. Without [links] the row only
 * says what's there.
 */
@Composable
internal fun ChapterRow(
    chapter: PathChapter,
    links: PlanLinks?,
    indent: Dp,
    rail: RailState? = null,
) {
    val isNext = chapter.state == PathChapter.State.CURRENT
    val chapterId = chapter.chapterId?.toString()
    val skillId = chapter.skillId
    val title = chapterTitle(chapter)
    val node = rail != null && chapter.onRailNode(isNext)
    val known = chapter.skills.isNotEmpty() && links != null
    val pending = chapter.writing && !chapter.far && chapterId == null
    var open by rememberSaveable(chapter.skillId, chapter.title) { mutableStateOf(false) }

    Column {
        ListRow(
            modifier = Modifier.rail(chapterRail(rail, chapter.state), gap = if (node) chapterNodeGap() else railNode() / 2),
            headline = { Text(text = title) },
            onClick =
                when {
                    links == null -> null
                    known -> ({ open = !open })
                    chapter.writing && skillId != null -> links.farTopic(FarTopic(skillId, title, chapter.lessonsTotal))
                    chapterId != null -> ({ links.chapter(chapterId) })
                    else -> null
                },
            supporting = if (pending) ({ Text(stringResource(R.string.plan_outside_not_ready)) }) else null,
            expanded = open.takeIf { known },
            highlighted = isNext && links != null,
            indent = indent,
            leading = { ChapterRowMark(chapter, isNext, node) },
            meta = chapter.cells?.let { cells -> { ChapterCells(cells) } },
        )
        if (known && open) FoldedNames(chapter.skills, indent, Modifier.railLine(rail.under()))
    }
}

/** A chapter on the rail that its mark needn't say anything about: next, part done or skipped. */
private fun PathChapter.onRailNode(isNext: Boolean): Boolean = !isNext && state != PathChapter.State.DONE && lessonsDone == 0L && !isSkipped

/**
 * Main's `ChapterRowMark`: what a chapter's row says by its mark, and on the rail ([node]) a dot for a chapter still ahead, lessons being written included, which TalkBack hears.
 */
@Composable
private fun ChapterRowMark(
    chapter: PathChapter,
    isNext: Boolean,
    node: Boolean,
) {
    val words = chapterLine(chapter)
    val spoken = Modifier.clearAndSetSemantics { words?.let { contentDescription = it } }
    when {
        node -> {
            Box(if (words != null) spoken else Modifier) { ChapterNode() }
        }

        else -> {
            Box(if (words != null) spoken else Modifier) { ChapterMark(chapter, isNext) }
        }
    }
}

/** Main's `StageEndRow`: what ends a stage, the learner's place once none of its chapters is. */
@Composable
internal fun StageEndRow(
    stage: PlanPathStage,
    end: PathStageEnd,
    links: PlanLinks,
    stageRail: RailState?,
) {
    val done = end.state == PathStageEnd.State.DONE
    val isPlace =
        stageRail == RailState.Place &&
            end.state == PathStageEnd.State.TODO &&
            stage.chapters.none { it.state == PathChapter.State.CURRENT }
    val rail = if (stageRail == RailState.Place && !isPlace) RailState.Ahead else stageRail
    val planItemId = end.planItemId?.toString()
    val trickster = end.kind == PathStageEnd.Kind.TRICKSTER
    val name = stringResource(if (trickster) R.string.checkpoint_trickster else R.string.story_kind_practice)
    val spoken =
        when {
            isPlace -> name + stringResource(R.string.plan_up_next_suffix)
            done -> name + stringResource(R.string.plan_done_suffix)
            else -> name
        }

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
        onClick = planItemId?.takeIf { trickster }?.let { { links.challenge(it) } },
        leading = {
            when {
                done -> StatusMark(MarkStatus.Done)
                trickster -> Trickster(Modifier.size(rowMarkSize()), face = true)
                else -> KindMark(LearnKind.Practice, Modifier.size(rowMarkSize()))
            }
        },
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
