package com.zoonk.android.feature.stages

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.goalcontent.FrequencyChip
import com.zoonk.android.feature.session.LessonPicture
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.scaffold.BarNoteRoom
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.barNoteInPage
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.GoalStageRow
import com.zoonk.api.models.GoalStages
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState
import kotlinx.coroutines.launch

internal enum class StagesSheet { Chapters, ExamDate, Skipped, Week, Standing }

/** Places past where the list opens that stay in sight: what comes next, on more than one screen. */
private const val SHOWN_AHEAD = 12

/** Fewer than this aren't worth a press. */
private const val LEAST_FOLDED = 5

private val GoalStageRow.places get() = if (closer == null) 1 else 2

/**
 * Main's `foldFarPlaces`: a plan can have hundreds of stages, and seeing them all is seeing how much is
 * left, so from the returned row on they wait behind one row.
 */
internal fun farStagesFrom(
    rows: List<GoalStageRow>,
    opening: Int,
): Int {
    if (opening !in rows.indices) return rows.size
    var ahead = if (rows[opening].closer?.state == StageCloser.State.CURRENT) -1 else 0
    var from = opening
    while (from < rows.size && ahead < SHOWN_AHEAD) ahead += rows[from++].places
    return if (rows.drop(from).sumOf { it.places } < LEAST_FOLDED) rows.size else from
}

@Composable
internal fun AllStages(
    app: AppContainer,
    page: PlanPageState,
    syllabus: PathSyllabus?,
    links: PlanLinks,
    back: () -> Unit,
    menu: @Composable () -> Unit,
    notes: @Composable () -> Unit,
    bar: @Composable (BarNoteRoom) -> Unit,
    standing: (() -> Unit)?,
    adjust: (() -> Unit)?,
    examDate: (() -> Unit)?,
) {
    val resource = app.plans.stages[page.goal.id]
    val read by resource.collectShown()
    val scope = rememberCoroutineScope()
    val stages = read.value
    PageScaffold(onBack = back, columnWidth = 640.dp, title = {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                page.goal.displayName,
                Modifier.weight(1f, fill = false),
                maxLines = if (isLargeText()) 1 else 2,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.titleMedium,
            )
            stages?.progress?.let {
                val button =
                    standing?.let { show ->
                        Modifier.clickable(role = Role.Button, onClick = show).sizeIn(minWidth = 48.dp, minHeight = 48.dp)
                    }
                Box(button ?: Modifier, contentAlignment = Alignment.Center) {
                    GoalShareMark(it)
                }
            }
        }
    }, actions = {
        adjust?.let {
            val label = stringResource(R.string.plan_adjust_plan)
            if (isLargeText()) {
                OutlinedIconButton(onClick = it, size = ButtonSize.Small) {
                    Icon(painterResource(R.drawable.ic_tune), contentDescription = label)
                }
            } else {
                OutlinedButton(onClick = it, size = ButtonSize.Small) { Text(label) }
            }
        }
        menu()
    }) { padding ->
        Column(Modifier.padding(padding).centeredColumn(640.dp)) {
            if (stages != null) {
                StageList(stages, page, syllabus, links::open, examDate, notes, bar)
            } else {
                if (read is LoadState.Failed || read is LoadState.Empty) {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                } else {
                    PageLoading()
                }
            }
        }
    }
}

@Composable
private fun StageList(
    stages: GoalStages,
    page: PlanPageState,
    syllabus: PathSyllabus?,
    open: (AppRoute) -> Unit,
    examDate: (() -> Unit)?,
    notes: @Composable () -> Unit,
    bar: @Composable (BarNoteRoom) -> Unit,
) {
    TrackShown(AnalyticsEvent.StagesViewed)
    var filter by rememberSaveable(stages.goalId) { mutableStateOf<String?>(null) }
    var showsFar by rememberSaveable(stages.goalId) { mutableStateOf(false) }
    val selected = stages.subjects.firstOrNull { it.name == filter }?.name
    val rows = stages.stages.filter { selected == null || it.subject == selected }
    Column(Modifier.fillMaxSize().padding(horizontal = pageMargin() - LIST_ITEM_INSET)) {
        if (stages.subjects.isNotEmpty()) {
            Row(
                Modifier.fadingHorizontalScroll(rememberScrollState()).padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SelectionChip(stringResource(R.string.catalog_all), selected == null, { filter = null })
                stages.subjects.forEach { subject ->
                    SelectionChip(subject.name, selected == subject.name, {
                        val detail = syllabus?.subjects?.firstOrNull { it.name == subject.name || it.shortName == subject.name }
                        if (selected == subject.name && detail != null) open(AppRoute.Subject(detail.key)) else filter = subject.name
                    }, trailingIcon = { Text(formatProgressShare(subject.progress.value, currentLocale())) })
                }
            }
        }
        val large = isLargeText()
        val width = if (large) 56.dp else 36.dp
        val here = stages.stages.firstOrNull { it.state == StageState.CURRENT || it.closer?.state == StageCloser.State.CURRENT }
        key(stages.goalId, selected) {
            val opening = rows.indexOfFirst { here != null && it.number >= here.number }.takeIf { it >= 0 } ?: rows.size
            val far = farStagesFrom(rows, opening)
            val state = rememberLazyListState((opening - 2).coerceAtLeast(0))
            val noteRoom = rememberBarNoteRoom(state)
            TrackBarEdge(state)

            fun LazyListScope.lines(lines: List<GoalStageRow>) =
                items(lines, key = { it.id }, contentType = { "stage" }) { stage ->
                    val show = { open(if (stage == here) AppRoute.Learn else AppRoute.Stage(stage.id)) }
                    val reached = here == null || stage.number <= here.number
                    val atCloser = stage.closer?.state == StageCloser.State.CURRENT
                    if (stage == rows.getOrNull(opening) && !atCloser) StageNotes(width, notes)
                    StageLine(stage, null, width, stage == rows.first(), reached, selected == null, show)
                    stage.closer?.let { closer ->
                        if (atCloser) StageNotes(width, notes)
                        StageLine(
                            stage,
                            closer,
                            width,
                            false,
                            reached && stage.state != StageState.CURRENT,
                            false,
                            closer.inStages()?.let { { open(it) } },
                        )
                    }
                }

            LazyColumn(
                state = state,
                modifier = Modifier.weight(1f).barNoteViewport(noteRoom),
                contentPadding = PaddingValues(bottom = noteRoom.height),
            ) {
                lines(rows.subList(0, far))
                if (far < rows.size) {
                    item(key = "far", contentType = "far") { FarStages(width, showsFar) { showsFar = !showsFar } }
                    if (showsFar) lines(rows.subList(far, rows.size))
                }
                item(key = "goal", contentType = "goal") {
                    val name = page.goal.displayName
                    // The top bar already names the goal, so all its flag says is an exam's day.
                    ListRow(
                        modifier = Modifier.stageTrack(width, first = rows.isEmpty(), last = true, reached = here == null),
                        headline = {
                            page.plan.examDate?.let { exam ->
                                Text(if (exam.date == null) stringResource(R.string.plan_add_exam_date) else examDateValue(exam))
                            }
                        },
                        leadingIsGlyph = false,
                        leading = {
                            Box(Modifier.size(width).background(MaterialTheme.colorScheme.surface), contentAlignment = Alignment.Center) {
                                Icon(
                                    painterResource(R.drawable.ic_flag),
                                    name,
                                    Modifier.size(20.dp),
                                    tint = MaterialTheme.colorScheme.onSurface,
                                )
                            }
                        },
                        chevron = false,
                        onClick = examDate,
                    )
                }
                if (opening == rows.size) {
                    item(key = "notes") { Column(Modifier.padding(horizontal = LIST_ITEM_INSET)) { notes() } }
                }
                barNoteInPage(noteRoom)
            }
            bar(noteRoom)
        }
    }
}

@Composable
private fun StageNotes(
    width: Dp,
    notes: @Composable () -> Unit,
) {
    Column(
        Modifier
            .stageTrack(width, first = false, reached = true)
            .padding(start = LIST_ITEM_INSET + width + 12.dp, end = LIST_ITEM_INSET),
    ) { notes() }
}

@Composable
private fun Modifier.stageTrack(
    width: Dp,
    first: Boolean,
    reached: Boolean,
    current: Boolean = false,
    last: Boolean = false,
): Modifier {
    val passed = MaterialTheme.colorScheme.tertiary
    val ahead = MaterialTheme.colorScheme.outlineVariant
    return drawBehind {
        val edge = (LIST_ITEM_INSET + width / 2).toPx()
        val x = if (layoutDirection == androidx.compose.ui.unit.LayoutDirection.Ltr) edge else size.width - edge
        val middle = Offset(x, center.y)
        if (!first) drawLine(if (reached) passed else ahead, Offset(x, 0f), middle, 3.dp.toPx())
        if (!last) drawLine(if (reached && !current) passed else ahead, middle, Offset(x, size.height), 3.dp.toPx())
    }
}

/** Its subject, and whether the exam asks its topic a lot: what a stage ahead is worth, which one that's over no longer needs to say. */
private fun stageFacts(
    stage: GoalStageRow,
    showSubject: Boolean,
): (@Composable () -> Unit)? {
    val subject = stage.subject?.takeIf { showSubject }
    val askedOften = stage.askedOften == true && stage.state != StageState.DONE
    if (subject == null && !askedOften) return null

    return {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            if (subject != null) Text(subject)
            if (askedOften) FrequencyChip()
        }
    }
}

@Composable
private fun StageLine(
    stage: GoalStageRow,
    closer: StageCloser?,
    width: Dp,
    first: Boolean,
    reached: Boolean,
    showSubject: Boolean,
    show: (() -> Unit)?,
) {
    val current = if (closer == null) stage.state == StageState.CURRENT else closer.state == StageCloser.State.CURRENT
    val done = if (closer == null) stage.state == StageState.DONE else closer.state == StageCloser.State.DONE
    val kind =
        when (closer?.kind) {
            StageCloser.Kind.TRICKSTER -> RoadCloser.Trickster
            StageCloser.Kind.CALL -> RoadCloser.Call
            else -> null
        }
    val title =
        when (kind) {
            RoadCloser.Trickster -> stringResource(R.string.checkpoint_trickster)
            RoadCloser.Call -> stringResource(R.string.session_block_call)
            null -> stage.title
        }
    val range = closer == null && stage.lastNumber > stage.number
    val style =
        if (current) {
            MaterialTheme.typography.titleMedium.copy(
                fontWeight = FontWeight.SemiBold,
            )
        } else {
            MaterialTheme.typography.titleSmall
        }
    ListRow(
        modifier = Modifier.stageTrack(width, first, reached, current),
        highlighted = current,
        highlightColor = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.09f),
        headlineStyle = style,
        headline = { Text(title, style = style) },
        supporting = stageFacts(stage, showSubject),
        stateDescription =
            when {
                current -> stringResource(R.string.catalog_you_are_here)
                done -> stringResource(R.string.plan_done)
                else -> null
            },
        leading = {
            val name = if (range) stagesName(stage.number, stage.lastNumber) else stageName(stage.number)
            Box(
                Modifier.width(width).clearAndSetSemantics { if (closer == null) contentDescription = name },
                contentAlignment = Alignment.Center,
            ) {
                if (range) {
                    StageRange(stage)
                } else {
                    RoadSymbol(RoadMark(stage.number, title, kind, done), current, false, isLargeText(), inList = true)
                }
            }
        },
        leadingIsGlyph = false,
        meta =
            if (current && closer == null) {
                { Text(stageCount(stage.lessonsDone.toInt(), stage.lessonsTotal.toInt())) }
            } else {
                null
            },
        trailing =
            when {
                closer == null && stage.picture != null -> {
                    { LessonPicture(stage.picture, 32.dp, outline = !done && !current) }
                }

                closer != null && done -> {
                    { Box(Modifier.size(32.dp), contentAlignment = Alignment.Center) { DoneMark() } }
                }

                else -> {
                    null
                }
            },
        chevron = false,
        onClick = show,
    )
}

/**
 * The stages far ahead, as the road's dots draw them. Their number stays out: it would say how much is left,
 * never how far the learner has come.
 */
@Composable
private fun FarStages(
    width: Dp,
    open: Boolean,
    toggle: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    ListRow(
        modifier = Modifier.stageTrack(width, first = false, reached = false),
        headline = { Text(stringResource(R.string.plan_far_stages), color = colors.onSurfaceVariant) },
        leading = {
            Column(
                Modifier.width(width).background(colors.surface).padding(vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                repeat(3) { Spacer(Modifier.size(4.dp).background(colors.onSurface.copy(alpha = 0.2f), CircleShape)) }
            }
        },
        leadingIsGlyph = false,
        expanded = open,
        onClick = toggle,
    )
}

@Composable
private fun StageRange(stage: GoalStageRow) {
    val done = stage.state == StageState.DONE
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 72.dp)
            .background(if (done) colors.tertiary else colors.surface, CircleShape)
            .then(if (done) Modifier else Modifier.border(1.dp, colors.onSurface.copy(alpha = 0.3f), CircleShape))
            .padding(vertical = 8.dp),
        verticalArrangement = Arrangement.SpaceBetween,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        RoadNumber(stage.number, filled = done)
        if (done) {
            Icon(painterResource(R.drawable.ic_check), null, Modifier.size(16.dp), tint = colors.background)
        } else {
            Spacer(Modifier.size(3.dp, 12.dp).background(colors.onSurface.copy(alpha = 0.2f), CircleShape))
        }
        RoadNumber(stage.lastNumber, filled = done)
    }
}
