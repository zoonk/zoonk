package com.zoonk.android.feature.stages

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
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
import com.zoonk.android.feature.feedback.FeedbackSheet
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
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.GoalStageRow
import com.zoonk.api.models.GoalStages
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState
import kotlinx.coroutines.launch

internal const val PLAN_DETAILS = "details"

@Composable
internal fun AllStages(
    app: AppContainer,
    page: PlanPageState,
    syllabus: PathSyllabus?,
    links: PlanLinks,
    back: () -> Unit,
    atLimit: Boolean,
    saving: Boolean,
    status: (LearnerSummaryGoal.Status) -> Unit,
    rename: GoalRename,
    report: FeedbackSheet?,
    adjust: (() -> Unit)?,
    examDate: (() -> Unit)?,
) {
    val resource = app.home.stages[page.goal.id]
    val read by resource.collectShown()
    val scope = rememberCoroutineScope()
    val stages = read.value
    PageScaffold(onBack = back, columnWidth = 640.dp, title = {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                page.goal.displayName,
                Modifier.weight(1f, fill = false),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.titleMedium,
            )
            stages?.progress?.let { GoalShareMark(it) }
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
        GoalMenu(page.goal, atLimit, saving, status, rename) { closing ->
            DropdownMenuItem(
                text = { Text(stringResource(R.string.plan_details)) },
                onClick = closing { links.open(AppRoute.Plan(PLAN_DETAILS)) },
            )
            examDate?.let { DropdownMenuItem(text = { Text(stringResource(R.string.plan_exam_date)) }, onClick = closing(it)) }
            PlanItems(page, links, report, true, closing)
            HorizontalDivider()
        }
    }) { padding ->
        Box(Modifier.padding(padding).centeredColumn(640.dp)) {
            when {
                stages != null -> StageList(stages, page, syllabus, links::open, examDate)
                read is LoadState.Failed || read is LoadState.Empty -> LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                else -> PageLoading()
            }
        }
    }
}

@Composable
internal fun StageList(
    stages: GoalStages,
    page: PlanPageState,
    syllabus: PathSyllabus?,
    open: (AppRoute) -> Unit,
    examDate: (() -> Unit)?,
) {
    TrackShown(AnalyticsEvent.StagesViewed)
    var filter by rememberSaveable(stages.goalId) { mutableStateOf<String?>(null) }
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
                    }, trailingIcon = { Text(formatPercent(subject.progress.value, currentLocale())) })
                }
            }
        }
        val large = isLargeText()
        val width = if (large) 56.dp else 36.dp
        val here = stages.stages.firstOrNull { it.state == StageState.CURRENT || it.closer?.state == StageCloser.State.CURRENT }
        key(stages.goalId, selected) {
            val opening = rows.indexOfFirst { here != null && it.number >= here.number }.takeIf { it >= 0 } ?: rows.size
            val state = rememberLazyListState((opening - 2).coerceAtLeast(0))
            LazyColumn(state = state) {
                items(rows, key = { it.id }, contentType = { "stage" }) { stage ->
                    val show = { open(if (stage == here) AppRoute.Learn else AppRoute.Stage(stage.id)) }
                    val reached = here == null || stage.number <= here.number
                    StageLine(stage, null, width, stage == rows.first(), reached, selected == null, show)
                    stage.closer?.let { closer ->
                        StageLine(stage, closer, width, false, reached && stage.state != StageState.CURRENT, false) {
                            val fight = closer.planItemId
                            if (closer.kind == StageCloser.Kind.TRICKSTER && fight != null) {
                                open(AppRoute.Challenge(fight.toString()))
                            } else {
                                show()
                            }
                        }
                    }
                }
                item(key = "goal", contentType = "goal") {
                    ListRow(
                        modifier = Modifier.stageTrack(width, first = rows.isEmpty(), last = true, reached = here == null),
                        headline = { Text(page.goal.displayName) },
                        leadingIsGlyph = false,
                        leading = {
                            Box(Modifier.size(width).background(MaterialTheme.colorScheme.surface), contentAlignment = Alignment.Center) {
                                Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(20.dp))
                            }
                        },
                        meta = page.plan.examDate?.let { { Text(examDateValue(it)) } },
                        chevron = false,
                        onClick = examDate,
                    )
                }
            }
        }
    }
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

@Composable
private fun StageLine(
    stage: GoalStageRow,
    closer: StageCloser?,
    width: Dp,
    first: Boolean,
    reached: Boolean,
    showSubject: Boolean,
    show: () -> Unit,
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
        supporting = stage.subject?.takeIf { showSubject }?.let { { Text(it) } },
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
