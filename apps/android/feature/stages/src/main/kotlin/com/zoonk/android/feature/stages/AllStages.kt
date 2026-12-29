package com.zoonk.android.feature.stages

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.session.LessonPicture
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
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
        adjust?.let { OutlinedButton(onClick = it, size = ButtonSize.Small) { Text(stringResource(R.string.plan_adjust_plan)) } }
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
                stages != null -> StageList(stages, syllabus, links::open)
                read is LoadState.Failed || read is LoadState.Empty -> LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                else -> PageLoading()
            }
        }
    }
}

@Composable
internal fun StageList(
    stages: GoalStages,
    syllabus: PathSyllabus?,
    open: (AppRoute) -> Unit,
) {
    var filter by rememberSaveable(stages.goalId) { mutableStateOf<String?>(null) }
    val selected = stages.subjects.firstOrNull { it.name == filter }?.name
    val rows = stages.stages.filter { selected == null || it.subject == selected }
    Column(Modifier.fillMaxSize().padding(horizontal = pageMargin() - LIST_ITEM_INSET)) {
        if (stages.subjects.isNotEmpty()) {
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SelectionChip(stringResource(R.string.catalog_all), selected == null, { filter = null })
                stages.subjects.forEach { subject ->
                    SelectionChip(subject.name, selected == subject.name, {
                        filter = subject.name
                    }, trailingIcon = { Text(formatPercent(subject.progress.value, currentLocale())) })
                }
            }
            syllabus?.subjects?.firstOrNull { it.name == selected || it.shortName == selected }?.let { subject ->
                ListRow(headline = { Text(subject.name) }, onClick = { open(AppRoute.Subject(subject.key)) })
            }
        }
        key(selected) {
            val here = rows.indexOfFirst { it.state == StageState.CURRENT || it.closer?.state == StageCloser.State.CURRENT }
            val state = rememberLazyListState((here - 3).coerceAtLeast(0))
            LazyColumn(state = state) {
                items(rows, key = { it.id }, contentType = { "stage" }) { stage ->
                    val show = {
                        open(
                            if (stage.state == StageState.CURRENT ||
                                stage.closer?.state == StageCloser.State.CURRENT
                            ) {
                                AppRoute.Learn
                            } else {
                                AppRoute.Stage(stage.id)
                            },
                        )
                    }
                    StageLine(stage, null, stage == rows.first(), stage == rows.last() && stage.closer == null, show)
                    stage.closer?.let { closer ->
                        StageLine(stage, closer, false, stage == rows.last()) {
                            val fight = closer.planItemId
                            if (closer.kind == StageCloser.Kind.TRICKSTER &&
                                fight != null
                            ) {
                                open(AppRoute.Challenge(fight.toString()))
                            } else {
                                show()
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StageLine(
    stage: GoalStageRow,
    closer: StageCloser?,
    first: Boolean,
    last: Boolean,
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
    val large = isLargeText()
    val width = if (large) 72.dp else 52.dp
    val ink = if (done) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.outlineVariant
    val subject = stage.subject?.takeIf { closer == null }
    val range = stage.lastNumber > stage.number
    ListRow(
        modifier =
            Modifier.fillMaxWidth().drawBehind {
                val edge = (LIST_ITEM_INSET + width / 2).toPx()
                val x = if (layoutDirection == androidx.compose.ui.unit.LayoutDirection.Ltr) edge else size.width - edge
                drawLine(ink, Offset(x, if (first) center.y else 0f), Offset(x, if (last) center.y else size.height), 2.dp.toPx())
            },
        headline = { Text(title) },
        supporting = subject?.let { { Text(it) } },
        leading = {
            val name = if (range) stagesName(stage.number, stage.lastNumber) else stageName(stage.number)
            Box(
                Modifier.width(width).clearAndSetSemantics { contentDescription = name },
                contentAlignment = Alignment.Center,
            ) {
                if (range) {
                    val locale = currentLocale()
                    val start = formatNumber(stage.number.toDouble(), locale)
                    val end = formatNumber(stage.lastNumber.toDouble(), locale)
                    Text(
                        "$start–$end",
                        Modifier.background(MaterialTheme.colorScheme.surface),
                        style = MaterialTheme.typography.labelSmall,
                        textAlign = TextAlign.Center,
                    )
                } else {
                    RoadSymbol(RoadMark(stage.number, title, kind), done, current, false, large)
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
            if (closer == null) {
                { LessonPicture(stage.picture, 32.dp, outline = !done) }
            } else {
                null
            },
        chevron = false,
        onClick = show,
    )
}
