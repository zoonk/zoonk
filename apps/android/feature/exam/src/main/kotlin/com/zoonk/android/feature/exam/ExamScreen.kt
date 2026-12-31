package com.zoonk.android.feature.exam

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.goalcontent.PlanSyllabusSection
import com.zoonk.android.feature.goalcontent.hasSubjectPages
import com.zoonk.android.feature.mock.MockEntryButton
import com.zoonk.android.feature.mock.mockEntryRoute
import com.zoonk.android.feature.speaking.SpeakingMockCard
import com.zoonk.android.feature.speaking.SpeakingPaperSection
import com.zoonk.android.feature.stages.examStanding
import com.zoonk.android.feature.stages.nextStop
import com.zoonk.android.feature.stages.planGoal
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.DetailPage
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.PathSyllabus
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun ExamScreen(
    app: AppContainer,
    navigator: AppNavigator,
    section: AppRoute.Exam.Section? = null,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val goalId = summary.value?.planGoal?.id

    if (goalId != null) {
        key(goalId) { GoalExam(goalId, app, navigator, section = section) }
        return
    }

    val scope = rememberCoroutineScope()
    ExamFrame(navigator, title = null) {
        when {
            summary is LoadState.Failed -> LoadFailedMessage(onRetry = { scope.launch { app.learnerSummary.summary.refresh() } })
            summary.value == null -> PageLoading()
            else -> NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Learn) })
        }
    }
}

@Composable
internal fun GoalExam(
    goalId: UUID,
    app: AppContainer,
    navigator: AppNavigator,
    section: AppRoute.Exam.Section? = null,
) {
    val exam = app.exams.exam[goalId]
    val mocks = app.mocks.options[goalId]
    val state by exam.collectShown()
    val options by mocks.collectShown()
    val isRefreshing by exam.isRefreshing.collectAsStateWithLifecycle()
    val viewModel = viewModel(key = "exam-$goalId") { ExamViewModel(app.exams, app.plans, goalId) }
    VisitOf(viewModel.visit)
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    TrackBarEdge(listState)
    val subjects = app.plans.syllabus[goalId]
    val syllabus = subjects.collectShown().value.value
    val refresh: () -> Unit = { listOf(exam, mocks, subjects, app.plans.progress[goalId]).forEach { scope.launch { it.refresh() } } }
    val loaded = state.value
    var landed by rememberSaveable { mutableStateOf(section == null) }
    LaunchedEffect(loaded != null) {
        if (landed || loaded == null) return@LaunchedEffect
        landed = true
        val target =
            when (section) {
                AppRoute.Exam.Section.Speaking -> ExamSection.Speaking
                AppRoute.Exam.Section.Result -> ExamSection.Result
                null -> return@LaunchedEffect
            }
        examSections(loaded, syllabus).indexOf(target).takeIf { it >= 0 }?.let { listState.scrollToItem(it + 1) }
    }

    val runningId =
        loaded
            ?.runningMocks
            ?.firstOrNull()
            ?.id
            ?.toString()
    val main = loaded?.let { exam -> options.value?.takeUnless { exam.isLastDays }?.takeIf { mockEntryRoute(it, runningId) != null } }
    ExamFrame(
        navigator = navigator,
        title = loaded?.examName,
        actions = { if (loaded != null) ReportProblemMenu(app, FeedbackTarget("exam")) },
        bottomBar =
            main?.let { entry ->
                {
                    TaskActions { main ->
                        MockEntryButton(entry, navigator::open, main, runningId = runningId)
                    }
                }
            },
    ) {
        PullToRefreshBox(isRefreshing = isRefreshing, onRefresh = refresh, modifier = Modifier.fillMaxSize()) {
            val current = state
            when {
                loaded != null -> {
                    ExamPage(loaded, syllabus, options.value, viewModel, app, navigator, listState)
                }

                current is LoadState.Failed && current.error != ApiError.NotFound -> {
                    LoadFailedMessage(onRetry = refresh)
                }

                current is LoadState.Failed || current is LoadState.Empty -> {
                    NotFoundMessage(
                        onGoHome = { navigator.showRoot(AppTab.Learn) },
                    )
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

@Composable
private fun ExamFrame(
    navigator: AppNavigator,
    title: String?,
    actions: @Composable RowScope.() -> Unit = {},
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    PageScaffold(
        onBack = { navigator.back() },
        title = { title?.let { Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis) } },
        actions = actions,
        bottomBar = bottomBar,
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) { content() }
    }
}

/**
 * The exam, its mocks and how they went, with each subject and what to know about the exam (its
 * days and how it's scored) beside them where there's room, else after them, as main's aside.
 */
@Composable
private fun ExamPage(
    exam: ExamView,
    syllabus: PathSyllabus?,
    options: MockOptions?,
    viewModel: ExamViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    listState: LazyListState,
) {
    val sheets = rememberExamSheets()
    val progress by app.plans.progress[exam.goalId].collectShown()
    val next = app.home.nextStop(exam.goalId)
    val preparation: (@Composable () -> Unit)? =
        examStanding(exam.goalId, progress.value, syllabus)?.let { standing ->
            { ExamPreparationRow(standing, next, syllabus?.subjects.orEmpty(), navigator, sheets.preparation) }
        }
    // The day before, on the day and after it, the exam leads the page and the mock exams are one row.
    val entry = exam.isLastDays && options?.options?.isNotEmpty() == true
    val mocks: (@Composable () -> Unit)? =
        if (exam.isLastDays && (exam.hasMockColumns || entry)) {
            { MocksRow(exam, entry, navigator, sheets.mocks) }
        } else {
            null
        }
    val aside: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
            if (!exam.isLastDays) ExamSubjects(exam)
            ExamAboutRows(exam, preparation, sheets, mocks)
        }
    }

    DetailPage(
        aside = { aside() },
        asideLabel = stringResource(R.string.exam_about),
        listState = listState,
    ) { asideBeside ->
        item(key = "hero", contentType = "hero") {
            ExamHero(exam)
        }
        examSections(exam, syllabus, viewModel, app, navigator)
        if (!asideBeside) {
            item(key = "about", contentType = "about") { aside() }
        }
    }
}

private enum class ExamSection { NoticeDay, Checklist, Result, Mocks, Subjects, Map, Speaking }

private fun examSections(
    exam: ExamView,
    syllabus: PathSyllabus?,
): List<ExamSection> =
    buildList {
        if (exam.noticeDay != null || exam.noSitting != null) add(ExamSection.NoticeDay)
        // The day before and on the day, the page is what to bring.
        if (exam.stage == ExamView.Stage.DAY_BEFORE || exam.stage == ExamView.Stage.EXAM_DAY) add(ExamSection.Checklist)
        if (exam.takesResult) add(ExamSection.Result)
        if (!exam.isLastDays && exam.hasMockColumns) add(ExamSection.Mocks)
        if (syllabus?.hasSubjectPages == true) add(ExamSection.Subjects)
        if (exam.format.isEmpty() && exam.map?.subjects?.isNotEmpty() == true) add(ExamSection.Map)
        if (exam.speaking != null || exam.speakingMock != null) add(ExamSection.Speaking)
    }

/** The Speaking section's item, after the hero; null when the exam has none. */

private fun LazyListScope.examSections(
    exam: ExamView,
    syllabus: PathSyllabus?,
    viewModel: ExamViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    examSections(exam, syllabus).forEach { section ->
        when (section) {
            ExamSection.NoticeDay -> {
                item(key = "notice-day", contentType = "notice-day") { NoticeDatesCard(exam, viewModel) }
            }

            ExamSection.Checklist -> {
                item(key = "moment", contentType = "checklist") { ExamChecklist(exam.dayChecklist, exam.tools) }
            }

            ExamSection.Result -> {
                item(key = "result", contentType = "result") { ExamResultSection(exam, viewModel) }
            }

            ExamSection.Mocks -> {
                item(key = "mocks", contentType = "mocks") { MockColumnsSection(exam, navigator) }
            }

            ExamSection.Subjects -> {
                syllabus?.let {
                    item(key = "subjects", contentType = "subjects") {
                        PlanSyllabusSection(
                            it,
                            onOpenSubject = { key -> navigator.open(AppRoute.Subject(key)) },
                            modifier = Modifier.bleed(LIST_ITEM_INSET),
                        )
                    }
                }
            }

            ExamSection.Map -> {
                exam.map?.let { map -> item(key = "map", contentType = "map") { ExamMapSection(map) } }
            }

            ExamSection.Speaking -> {
                item(key = "speaking", contentType = "speaking") { ExamSpeaking(exam, navigator) }
            }
        }
    }
}

@Composable
private fun ExamSpeaking(
    exam: ExamView,
    navigator: AppNavigator,
) {
    val paper = exam.speaking
    val speakingMock = exam.speakingMock
    if (paper != null) {
        val context = LocalContext.current
        SpeakingPaperSection(
            paper = paper,
            goalId = exam.goalId,
            openTask = null,
            open = navigator::open,
            openWeb = { openWebPage(context, it) },
            from = FROM_EXAM,
        )
    } else if (speakingMock != null) {
        SpeakingMockCard(
            speakingMock,
            exam.goalId,
            exam.speakingMockPaused,
            open = navigator::open,
            from = FROM_EXAM,
        )
    }
}

@Composable
private fun MocksRow(
    exam: ExamView,
    entry: Boolean,
    navigator: AppNavigator,
    opened: MutableState<Boolean>,
) {
    val taken = exam.mocks.size
    SheetRow(
        R.drawable.ic_timer,
        stringResource(R.string.exam_mocks_title),
        opened = opened,
        trailing = if (taken > 0) ({ Text(pluralStringResource(R.plurals.exam_mocks_taken, taken, taken)) }) else null,
    ) {
        if (exam.hasMockColumns) MockColumnsChart(exam, navigator)
        if (entry) {
            OutlinedButton(onClick = { navigator.open(AppRoute.MockChooser) }, size = ButtonSize.Small) {
                Text(stringResource(R.string.mock_take))
            }
        }
    }
}

/** The day before, on the day and after it, a mock exam isn't the page's main action. */
internal val ExamView.isLastDays: Boolean
    get() = stage == ExamView.Stage.DAY_BEFORE || stage == ExamView.Stage.EXAM_DAY || stage == ExamView.Stage.AFTER_EXAM

private const val FROM_EXAM = "exam"
