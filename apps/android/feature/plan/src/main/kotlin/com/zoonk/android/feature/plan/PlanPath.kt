package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.planOutsideReason
import com.zoonk.android.feature.today.FoldChevron
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanCourse
import com.zoonk.api.models.PlanFundedMocksInner
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseCheckpoint
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.util.UUID
import kotlin.math.roundToInt

internal fun PlanPhase.hasPhaseTopics(): Boolean = chapters.any { !it.isWritingAhead } || leftOut.isNotEmpty()

private fun PlanPhase.canOpen(): Boolean = hasPhaseTopics() || checkpoint != null || mocks.nextDate != null

@Composable
internal fun PathSection(
    page: PlanPageState,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    alphabet: (@Composable () -> Unit)? = null,
    course: PlanCourse? = null,
    test: (@Composable () -> Unit)? = null,
) {
    val phases = page.plan.phases
    val roadmap = page.plan.roadmapPhases
    val openIndex = findOpenPhase(phases)
    val place = findPlacePhase(phases)
    val beforeFinish = phases.filter { it.kind != PlanPhase.Kind.AFTER_EXAM }
    val afterExam = phases.filter { it.kind == PlanPhase.Kind.AFTER_EXAM }
    val alignChevron = links.hasExam || phases.any { it.canOpen() }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_your_path))

        alphabet?.invoke()
        test?.let { Column(Modifier.bleed(LIST_ITEM_INSET)) { it() } }

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            beforeFinish.forEachIndexed { position, phase ->
                val edge = RailEdge.Start.takeIf { position == 0 }
                PhaseItem(page, phase, phase.index == openIndex, links, alignChevron, phaseRail(phase, place), edge)
            }
            FinishItem(
                page,
                links,
                alignChevron,
                rail =
                    if (phases.all {
                            it.state == PlanPhase.State.DONE
                        }
                    ) {
                        RailState.Walked
                    } else {
                        RailState.Ahead
                    },
            )
            afterExam.forEach { phase ->
                PhaseItem(page, phase, phase.index == openIndex, links, alignChevron)
            }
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

/** Main's `PendingRedoSection`: the lessons the learner asked to redo, each on the day it comes. */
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
                    meta = redo.date?.let { date -> { TrailingText(nearPlanDate(date.toJavaLocalDate(), page.today)) } },
                )
            }
        }
    }
}

@Composable
private fun PhaseItem(
    page: PlanPageState,
    phase: PlanPhase,
    open: Boolean,
    links: PlanLinks,
    alignChevron: Boolean,
    rail: RailState? = null,
    edge: RailEdge? = null,
) {
    val name = phaseName(phase, page.mocksRequirePlus)
    val own = phase.ownChapter(name)
    val under = rail.under()

    if (own != null) {
        val chapterId = own.chapterId.toString()
        val isNext = own.state == PlanPhaseChaptersInner.State.CURRENT
        val hasMore = phase.leftOut.isNotEmpty() || (open && (phase.checkpoint != null || phase.mocks.nextDate != null))
        Column {
            PhaseRow(
                page.plan,
                phase,
                // The left-out row under it says what this phase's line would.
                phaseMeta(page, phase.copy(leftOut = emptyList()), open),
                paused = page.isPaused,
                module = !page.isExam,
                onClick = { links.chapter(chapterId) },
                highlighted = isNext,
                nextChapter = own.takeIf { isNext },
                rail = if (rail == RailState.Place && hasMore) RailState.Walked else rail,
                edge = edge,
            )
            LeftOutTopicsRow(phase.leftOut, indent = 0.dp, rail = under)
            if (open) {
                phase.mocks.nextDate?.let { MockRow(page, it.toJavaLocalDate(), links, phase.mocks.nextPlanItemId, rail = under) }
                phase.checkpoint?.let { CheckpointRow(page, phase, it, links, rail = under) }
            }
        }
        return
    }

    if (!phase.canOpen()) {
        PhaseRow(
            page.plan,
            phase,
            phaseMeta(page, phase, open),
            paused = page.isPaused,
            module = !page.isExam,
            alignChevron = alignChevron,
            rail = rail,
            edge = edge,
        )
        return
    }

    // Keyed by whether it's the open phase, so one opened or shut by hand keeps it until the plan moves on.
    var expanded by rememberSaveable(phase.index, open) { mutableStateOf(open) }
    val byPlace = phase.isNamedLikeAChapter(name)

    Column {
        PhaseRow(
            page.plan,
            phase,
            phaseMeta(page, phase, open),
            paused = page.isPaused,
            module = !page.isExam,
            onClick = { expanded = !expanded },
            expanded = expanded,
            leftOutTopics = leftOutLine(phase),
            // The current phase keeps its name open, as main's does.
            byPlace = byPlace && expanded && phase.state != PlanPhase.State.CURRENT,
            rail = if (rail == RailState.Place && expanded) RailState.Walked else rail,
            edge = edge,
        )
        if (expanded) {
            PhaseChapters(page, phase, links, rail = rail)
            phase.mocks.nextDate?.let { MockRow(page, it.toJavaLocalDate(), links, phase.mocks.nextPlanItemId, rail = under) }
        }
    }
}

/** A phase's row on the path: its mark, what the learner can do by its end (else its name) over [line], and when it ends. */
@Composable
internal fun PhaseRow(
    plan: Plan,
    phase: PlanPhase,
    line: PlanDateWords?,
    onClick: (() -> Unit)? = null,
    highlighted: Boolean = false,
    expanded: Boolean? = null,
    byPlace: Boolean = false,
    nextChapter: PlanPhaseChaptersInner? = null,
    paused: Boolean = false,
    leftOutTopics: Int = 0,
    alignChevron: Boolean = false,
    rail: RailState? = null,
    edge: RailEdge? = null,
    monthly: Boolean = false,
    mocks: Int = 0,
    module: Boolean = true,
) {
    // A paused plan's phases end when the learner resumes, so no date says otherwise, as main's `usePhaseEnd`.
    val date = if (paused) null else phaseEnd(plan, phase, plan.today, monthly)
    val name = phaseRowName(phase, plan.access.mocksRequirePlus, byPlace)
    val state =
        if (nextChapter != null && phase.state != PlanPhase.State.CURRENT) {
            stringResource(R.string.plan_up_next_suffix)
        } else {
            phaseStateWords(phase.state)
        }
    // Main's `PhaseLeftOut`: the skipped mark says a phase the learner knows or took out; only time is said in words.
    val reason = if (phase.state == PlanPhase.State.LEFT_OUT) planOutsideReason(phase.notPlannedReason, module) else null
    val shownReason = reason?.takeIf { phase.notPlannedReason == "time" }
    val spoken = listOfNotNull(name + state, reason?.takeIf { shownReason == null }).joinToString(", ")
    val line = line ?: shownReason?.let(::sameWords)
    val color =
        if (phase.state == PlanPhase.State.DONE || phase.state == PlanPhase.State.LEFT_OUT) {
            MaterialTheme.colorScheme.onSurfaceVariant
        } else {
            MaterialTheme.colorScheme.onSurface
        }

    ListRow(
        modifier = Modifier.rail(rail, edge, gap = railNode() / 2),
        chevronSpace = alignChevron,
        headline = {
            Text(
                text = name,
                modifier = Modifier.semantics { contentDescription = spoken },
                color = color,
            )
        },
        onClick = onClick,
        highlighted = highlighted,
        expanded = expanded,
        leading = {
            when {
                nextChapter != null -> ChapterMark(nextChapter, isNext = true)
                rail != null -> PhaseNode(phase.state)
                else -> PhaseMark(phase)
            }
        },
        // Open, the fold under it names what the left-out line counts.
        supporting =
            if (line == null && (leftOutTopics == 0 || expanded == true)) {
                null
            } else {
                {
                    line?.let { Text(it.text, Modifier.semantics { contentDescription = it.spoken }) }
                    if (expanded != true) LeftOutTopicsLine(leftOutTopics)
                }
            },
        meta =
            if (date == null && mocks == 0) {
                null
            } else {
                {
                    if (mocks > 0) MockCount(mocks)
                    date?.let { TrailingText(it) }
                }
            },
        // Main's PathRowBody gives its titles 9rem. Scale the base size before multiplying because Android scales text nonlinearly.
        headlineBasis = with(LocalDensity.current) { 16.sp.toDp() * 9 },
    )
}

/** How many of a phase's topics its row's line says the plan's date leaves out: none when another reason speaks for it, as main's `PhaseLeftOut`. */
internal fun leftOutLine(phase: PlanPhase): Int =
    when {
        phase.state == PlanPhase.State.LEFT_OUT || phase.state == PlanPhase.State.UNFINISHED || phase.challengeLeftOut -> 0
        else -> phase.leftOut.size
    }

/** Main's `PhaseWhen`: when a phase ends ([phaseEnd]'s rule), the same wherever it shows: a short plan's days or its end ("Wed, Nov 10", "Jan 2027"). */
@Composable
internal fun phaseEnd(
    page: PlanPageState,
    phase: PlanPhase,
): PlanDateWords? = phaseEnd(page.plan, phase, page.today)

/** [monthly] gives every phase its month and year, for a plan seen whole before it starts (main's `PhaseWhen`). */
@Composable
fun phaseEnd(
    plan: Plan,
    phase: PlanPhase,
    today: LocalDate,
    monthly: Boolean = false,
): PlanDateWords? =
    when (val end = plan.phaseEnd(phase)) {
        null -> {
            null
        }

        is PhaseEnd.Days -> {
            shortDays(plan, phase)?.let(::sameWords)
        }

        PhaseEnd.Later -> {
            laterWords()
        }

        is PlanEnd -> {
            val month = end.month || (monthly && !end.year)
            val day = !month && !end.year
            val weekday = day && phase.state == PlanPhase.State.CURRENT && !isInAnotherYear(end.date, today)
            endWords(
                formatPlanDate(end.date, today, currentLocale(), month = month, weekday = weekday, year = end.year),
                end.estimate,
                month = month,
                year = end.year,
            )
        }
    }

/** An end not in the plan yet: its work is still owed, past the years the plan lays out. */
@Composable
internal fun laterWords() =
    stringResource(R.string.plan_ends_later).let { ends -> PlanDateWords(stringResource(R.string.plan_later), ends, line = ends) }

/**
 * A phase's or the goal's end as it's shown ("Nov 10", "Jan 2027"), as TalkBack says it ("Ends about Nov 10"), and in
 * words where a day, a month ([month]) and a year ([year]) each take their own ("Ends Jan 2027").
 */
@Composable
fun endWords(
    date: String,
    estimate: Boolean,
    month: Boolean,
    year: Boolean = false,
): PlanDateWords {
    val line =
        when {
            year -> stringResource(R.string.plan_ends_year, date)
            month -> stringResource(R.string.plan_ends_month, date)
            else -> stringResource(R.string.plan_ends, date)
        }
    val spoken =
        when {
            !estimate -> stringResource(R.string.plan_ends, date)
            year -> stringResource(R.string.plan_ends_about_year, date)
            month -> stringResource(R.string.plan_ends_about_month, date)
            else -> stringResource(R.string.plan_ends_about, date)
        }
    return PlanDateWords(date, spoken, date = true, line = line)
}

@Composable
private fun phaseMeta(
    page: PlanPageState,
    phase: PlanPhase,
    open: Boolean,
): PlanDateWords? {
    // [PhaseRow] says why a phase is left out.
    if (phase.state == PlanPhase.State.LEFT_OUT) return null
    if (phase.state == PlanPhase.State.UNFINISHED) {
        val leftOut = (phase.lessonsTotal - phase.lessonsDone).toInt()
        return sameWords(
            if (leftOut > 0) {
                pluralStringResource(R.plurals.plan_lessons_not_studied, leftOut, leftOut)
            } else {
                challengeNotInPlan(page)
            },
        )
    }
    if (phase.challengeLeftOut) return sameWords(challengeNotInPlan(page))
    // Its left-out line says so, drawn with the fold's mark ([LeftOutTopicsLine]).
    if (phase.leftOut.isNotEmpty()) return null
    // Main's `PhaseResume`: nothing continues while the goal is paused.
    if (phase.state != PlanPhase.State.CURRENT || open || page.isPaused) return null

    if (phase.lessonsDone < phase.lessonsTotal) {
        val resumes =
            phase.chapters
                .filter { it.state != PlanPhaseChaptersInner.State.DONE }
                .mapNotNull { it.nextDate?.toJavaLocalDate() }
                .minOrNull() ?: return null
        return sameWords(
            if (resumes == page.today) {
                stringResource(R.string.plan_continues_today)
            } else {
                stringResource(R.string.plan_continues_on, formatPlanDate(resumes, page.today, currentLocale()))
            },
        )
    }
    return null
}

internal fun sameWords(text: String) = PlanDateWords(text, text)

@Composable
private fun PhaseMark(phase: PlanPhase) {
    when (phase.state) {
        PlanPhase.State.DONE -> StatusMark(MarkStatus.Done)
        PlanPhase.State.CURRENT -> CurrentPhaseMark()
        else -> StatusMark(MarkStatus.Todo)
    }
}

/** Main's `CurrentPhaseMark`: where the learner is in the plan, an ink dot in a faint ring of its ink. */
@Composable
private fun CurrentPhaseMark() {
    val ink = MaterialTheme.colorScheme.onSurface
    Canvas(Modifier.size(markSize())) {
        drawCircle(ink.copy(alpha = CURRENT_RING_ALPHA), radius = (CURRENT_DOT + CURRENT_RING).toPx())
        drawCircle(ink, radius = CURRENT_DOT.toPx())
    }
}

private val CURRENT_DOT = 5.dp
private val CURRENT_RING = 4.dp
private const val CURRENT_RING_ALPHA = 0.15f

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

@Composable
internal fun PhaseChapters(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    rail: RailState? = null,
) {
    var showAll by rememberSaveable { mutableStateOf(false) }
    val rows = phase.chapters.filterNot { it.isWritingAhead }
    val window = chapterWindow(rows.map { it.state })
    val hidden = rows.size - (window.last - window.first + 1).coerceAtLeast(0)
    val shown = if (showAll) rows else rows.slice(window)
    val units = page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE

    val under = rail.under()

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
                rail = under,
            ) { showAll = !showAll }
        }
        LeftOutTopicsRow(phase.leftOut, indent = 0.dp, rail = under)
        phase.checkpoint?.let { CheckpointRow(page, phase, it, links, rail = under) }
    }
}

/** Main's left-out row: the topics the plan's date leaves out of a phase or a module, folded under one row that names them. */
@Composable
internal fun LeftOutTopicsRow(
    names: List<String>,
    indent: Dp,
    rail: RailState? = null,
) {
    if (names.isEmpty()) return
    var open by rememberSaveable { mutableStateOf(false) }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    Column {
        ListRow(
            modifier = Modifier.rail(rail),
            headline = { Text(pluralStringResource(R.plurals.plan_left_out_topics, names.size, names.size), color = muted) },
            onClick = { open = !open },
            indent = indent,
            expanded = open,
            leading = { LeftOutMark(FOLD_MARK) },
        )
        if (open) FoldedNames(names, indent, Modifier.railLine(rail))
    }
}

/**
 * Main's `LeftOutTopicsLine`: under a module's or a phase's name, how many of its topics the plan's date leaves out,
 * after the fold's mark so it reads as a different line from what the row holds.
 */
@Composable
internal fun LeftOutTopicsLine(count: Int) {
    if (count == 0) return
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        LeftOutMark(LINE_MARK)
        Text(
            pluralStringResource(R.plurals.plan_left_out_topics, count, count),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Main's `CircleMinusIcon` at 70% of the muted ink, as a topic left out of the plan is marked. */
@Composable
private fun LeftOutMark(size: Dp) {
    Icon(
        painterResource(R.drawable.ic_do_not_disturb_on),
        contentDescription = null,
        modifier = Modifier.size(size * glyphScale()),
        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
    )
}

/** The glyph's ink is 20/24 of its box: 16dp draws main's 13dp list mark, 12dp its 10dp line mark. */
private val FOLD_MARK = 16.dp
private val LINE_MARK = 12.dp

/** Main's `FoldedNames`: names a fold opens to, which open nothing themselves, as one quiet list of bullets hanging off the rows' title edge. */
@Composable
private fun FoldedNames(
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

/** Without [links] the row only says what's there, and opens nothing. */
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
    val opensChapter = !(chapter.writing && skillId != null) && chapterId != null
    val node = rail != null && chapter.onRailNode(isNext)

    ListRow(
        modifier = Modifier.rail(chapterRail(rail, chapter.state), gap = if (node) chapterNodeGap() else railNode() / 2),
        headline = {
            Text(
                text = title,
                color =
                    if (chapter.writing) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        },
        onClick =
            when {
                links == null -> null
                chapter.writing && skillId != null -> links.farTopic(FarTopic(skillId, title, chapter.plannedLessons, chapter.nextDate))
                chapterId != null -> ({ links.chapter(chapterId) })
                else -> null
            },
        highlighted = isNext && opensChapter && links != null,
        indent = indent,
        leading = { ChapterRowMark(chapter, isNext, node) },
    )
}

/** A chapter on the rail that its mark needn't say anything about: next, part done, skipped, being written or deeper. */
private fun PlanPhaseChaptersInner.onRailNode(isNext: Boolean): Boolean =
    !isNext && state != PlanPhaseChaptersInner.State.DONE && !writing && !deeper && lessonsDone == 0L && !isSkipped

/**
 * Main's `ChapterRowMark`: what a chapter's row says by its mark, where it once said it in a line: being written (a
 * spinner), more on an earlier topic (the review mark), and on the rail ([node]) a dot for a chapter still ahead.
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

/** The legend names the mark by what it is: the Trickster's name waits for his intro, while a language plan's call is already its name. */
@Composable
internal fun legendChallengeName(page: PlanPageState): String =
    if (page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE) challengeName(page) else stringResource(R.string.plan_legend_phase_questions)

@Composable
private fun challengeNotInPlan(page: PlanPageState): String =
    stringResource(
        if (page.goal.kind ==
            LearnerSummaryGoal.Kind.LANGUAGE
        ) {
            R.string.plan_call_not_in_plan
        } else {
            R.string.plan_trickster_not_in_plan
        },
    )

/** Main's ordered mock and Trickster rows: a phase's next mock and its Trickster in the order the learner meets them. */
@Composable
internal fun PhaseEvents(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    railAt: (PhaseEventPlace) -> RailState? = { null },
) {
    phase.orderedEvents().forEach { event ->
        when (event) {
            PhaseEventPlace.Mock -> {
                phase.mocks.nextDate?.let { MockRow(page, it.toJavaLocalDate(), links, phase.mocks.nextPlanItemId, rail = railAt(event)) }
            }

            else -> {
                phase.checkpoint?.let { CheckpointRow(page, phase, it, links, rail = railAt(event)) }
            }
        }
    }
}

/** A phase's challenge on the path: the Trickster or a language plan's call, and when it comes. */
@Composable
internal fun CheckpointRow(
    page: PlanPageState,
    phase: PlanPhase,
    checkpoint: PlanPhaseCheckpoint,
    links: PlanLinks,
    rail: RailState? = null,
) {
    val done = checkpoint.state == PlanPhaseCheckpoint.State.DONE
    // A locked one is never in a session, so it keeps its planned day.
    val whenPlanned = if (checkpoint.locked) PlanPhaseCheckpoint.`When`.DATE else checkpoint.`when`
    val date = checkpoint.date?.toJavaLocalDate()
    val trailing =
        when {
            done -> {
                sameWords(stringResource(R.string.plan_challenge_won))
            }

            // A paused plan has nothing planned until the learner resumes, as [PhaseRow]'s end.
            page.isPaused -> {
                null
            }

            // Dated today, the next session is today's, which may already be under way.
            whenPlanned == PlanPhaseCheckpoint.`When`.NEXT_SESSION && date == page.today -> {
                sameWords(stringResource(R.string.plan_today))
            }

            whenPlanned == PlanPhaseCheckpoint.`When`.NEXT_SESSION -> {
                sameWords(stringResource(R.string.plan_challenge_next_session))
            }

            else -> {
                when (val day = page.plan.challengeDay(phase)) {
                    PhaseEnd.Later -> sameWords(stringResource(R.string.plan_later))
                    is PlanEnd -> planDate(day.date, page.today, day.estimate, day.month, day.year)
                    else -> null
                }
            }
        }
    val planItemId = checkpoint.planItemId?.toString()

    ListRow(
        modifier = Modifier.rail(if (done && rail != null) RailState.Walked else rail),
        highlighted = rail == RailState.Place && !done,
        chevronSpace = true,
        headline = {
            Text(
                text = challengeName(page),
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
        },
        onClick = planItemId?.let { { links.challenge(it) } },
        leading = { PhaseCheckpointMark(page, Modifier.size(rowMarkSize())) },
        meta =
            trailing?.let { { TrailingText(it) } },
    )
}

@Composable
internal fun MockRow(
    page: PlanPageState,
    date: LocalDate,
    links: PlanLinks,
    itemId: UUID?,
    rail: RailState? = null,
) {
    val funded = page.plan.fundedMocks.firstOrNull { it.scheduledFor?.toJavaLocalDate() == date }
    val scheduled = itemId ?: funded?.id
    val onClick: (() -> Unit)? =
        when {
            scheduled != null -> {
                { links.challenge(scheduled.toString()) }
            }

            links.hasExam -> {
                links::exam
            }

            else -> {
                null
            }
        }
    val locale = currentLocale()
    val minutes = funded?.minutes?.takeIf { it > 0 }

    val name = stringResource(R.string.plan_mock_exam)
    val reschedule =
        scheduled?.takeIf {
            links.scheduleMock != null && (funded == null || funded.status == PlanFundedMocksInner.Status.TODO)
        }

    ListRow(
        modifier = Modifier.rail(rail),
        highlighted = rail == RailState.Place,
        chevronSpace = true,
        headline = { Text(name) },
        onClick = onClick,
        leading = { KindMark(LearnKind.Mock) },
        supporting = minutes?.let { { Text(formatMinutes(it.roundToInt(), locale)) } },
        meta = { TrailingText(planDate(date, page.today)) },
        // Its schedule is one of its options, as main's row keeps "Change schedule" in its menu.
        trailing =
            reschedule?.let { id ->
                {
                    var open by remember { mutableStateOf(false) }
                    Box {
                        MoreButton(
                            onClick = { open = true },
                            contentDescription = stringResource(R.string.today_step_more_options, name),
                            quiet = true,
                        )
                        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.mock_schedule_change)) },
                                onClick = {
                                    open = false
                                    links.scheduleMock?.invoke(id.toString())
                                },
                            )
                        }
                    }
                }
            },
    )
}

/** Main's `MockCount`: how many mocks a phase ahead holds, as the mock's mark and a number. */
@Composable
internal fun MockCount(count: Int) {
    val spoken = pluralStringResource(R.plurals.plan_mock_exams_count, count, count)
    Row(
        Modifier.clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(R.drawable.ic_timer),
            contentDescription = null,
            modifier = Modifier.size(14.dp * glyphScale()),
            tint = MaterialTheme.zoonk.kindMock,
        )
        Text(count.toString(), style = MaterialTheme.zoonkType.data, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
internal fun FinishItem(
    page: PlanPageState,
    links: PlanLinks,
    alignChevron: Boolean,
    rail: RailState? = null,
    edge: RailEdge? = RailEdge.End,
) {
    val finish =
        page.finish?.let { planDate(it.date, page.today, it.estimate, it.month, it.year) }
            ?: when {
                page.isExam -> sameWords(stringResource(R.string.plan_date_to_be_confirmed))
                page.plan.forecast == PlanForecast.Beyond && !page.isPaused -> laterWords()
                else -> null
            }

    ListRow(
        modifier = Modifier.rail(rail, edge),
        chevronSpace = alignChevron,
        headline = { Text(page.goal.displayName) },
        onClick = if (links.hasExam) links::exam else null,
        leading = { FlagMark() },
        meta = finish?.let { { TrailingText(it) } },
    )
}

@Composable
internal fun FlagMark() {
    MarkIcon(R.drawable.ic_flag)
}

internal val SHEET_MARGIN = 24.dp

@Composable
internal fun MetaLine(
    text: String,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Text(text = text, style = MaterialTheme.typography.bodyMedium, color = color)
}

/** Main's `ListRowTrailing` on every Plan row and line: a date is data in mono, words keep the text face. */
@Composable
internal fun TrailingText(words: PlanDateWords) {
    Text(
        text = words.text,
        modifier = Modifier.semantics { contentDescription = words.spoken },
        style = if (words.date) MaterialTheme.zoonkType.data else MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PhaseDetailsSheet(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.verticalScroll(rememberScrollState()).padding(start = SHEET_MARGIN, end = SHEET_MARGIN, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            PhaseDetails(page, phase, links)
        }
    }
}

@Composable
internal fun ColumnScope.PhaseDetails(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
) {
    val learn = phase.kind == PlanPhase.Kind.LEARN
    val name = phaseName(phase, page.mocksRequirePlus)
    // Main's `PhaseDetails`: a phase named like one of the chapters listed under it goes by its place; the current one keeps its name, as the band and the phase line give it.
    val byPlace = learn && phase.state != PlanPhase.State.CURRENT && phase.isNamedLikeAChapter(name)
    // From the phase's start to the end it's named by everywhere, or a short plan's days.
    val range =
        when (val end = page.plan.phaseEnd(phase).takeUnless { page.isPaused }) {
            null -> {
                null
            }

            is PhaseEnd.Days, PhaseEnd.Later -> {
                phaseEnd(page, phase)?.text
            }

            is PlanEnd -> {
                phase.start?.let { start ->
                    stringResource(
                        R.string.plan_date_range,
                        // Main's `getPhaseStart`: a phase ahead starts where the one before it ends, so it's an estimate whenever its end is.
                        planDate(start, page.today, end.estimate && phase.state == PlanPhase.State.UPCOMING, end.month, end.year).text,
                        planDate(end.date, page.today, end.estimate, end.month, end.year).text,
                    )
                }
            }
        }
    val lessons =
        when (phase.state) {
            PlanPhase.State.LEFT_OUT -> {
                stringResource(R.string.plan_not_in_your_plan)
            }

            PlanPhase.State.DONE -> {
                stringResource(R.string.plan_done)
            }

            else -> {
                pluralStringResource(
                    R.plurals.plan_lessons_of,
                    phase.lessonsTotal.toInt(),
                    phase.lessonsDone.toInt(),
                    phase.lessonsTotal.toInt(),
                )
            }
        }

    Column {
        Text(
            text = phaseRowName(phase, page.mocksRequirePlus, byPlace),
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.zoonkType.sheetTitle,
        )
        Text(
            text = listOfNotNull(range, lessons).factsLine(),
            style = MaterialTheme.zoonkType.data,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }

    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        if (learn) {
            PhaseChapters(page, phase, links)
        } else {
            if (phase.mocks.nextDate == null && phase.mocks.count > 0) {
                Row(
                    modifier = Modifier.padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    MetaLine(pluralStringResource(R.plurals.plan_mock_exams_count, phase.mocks.count.toInt(), phase.mocks.count.toInt()))
                }
            }
            PhaseEvents(page, phase, links)
        }
    }
}
