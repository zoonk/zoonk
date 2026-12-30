package com.zoonk.android.feature.today

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.FollowedBrandRow
import com.zoonk.android.feature.exam.rememberExamChecklist
import com.zoonk.android.feature.missions.MissionTarget
import com.zoonk.android.feature.missions.OnboardingMissionActions
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.plan.PLAN_REBUILD_REFRESH
import com.zoonk.android.feature.plan.WhileShown
import com.zoonk.android.feature.plan.rememberExamChoicePicks
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopSkipSurface
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.StopSkipVisit
import com.zoonk.android.feature.session.page
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.subscription.shownAllowance
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.barNoteInPage
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.LessonGenerationStatus
import com.zoonk.api.models.Today
import com.zoonk.api.models.WeeklyRecap
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/** What Today shows of a goal, worked out once per read. */
internal class TodayModel(
    val read: TodayRead.Day,
    /** A connection failure lets the learner ask again. */
    waitEnded: Boolean = false,
) {
    val today = read.today
    val goalId: UUID = today.goal.id
    val study = read.next as? GoalNextView.Study

    /** The next lessons are being made ready now. */
    val preparing = (read.next as? GoalNextView.Preparing)?.writing == true && !waitEnded

    val pageMission = today.pageMission?.known()

    /** The free lessons left, from three left; null for a learner with no cap to plan around. */
    val allowance = today.allowance.shownAllowance(AllowanceItem.Kind.LESSON_START)

    fun isLocked(stop: PathStop): Boolean = stop.hold != null

    fun writtenLesson(stop: PathStop): String? {
        val id = stop.lessonId?.toString() ?: return null
        return id.takeIf {
            stop.kind == StopKind.Lesson && stop.canStart && !isLocked(stop) && !stop.writing &&
                today.lessonStatus[id] == LessonGenerationStatus.READY
        }
    }

    val writtenLessons = read.next.rows.mapNotNull(::writtenLesson)

    val lessonsBeingWritten: Set<UUID> =
        read.next.rows
            .filter { it.writing && !it.isOver }
            .mapNotNull { it.lessonId }
            .toSet()
}

/** Where Today's taps lead; none does anything while a goal switch is on its way. */
internal class TodayActions(
    val canStart: () -> Boolean,
    val start: (PathStop, TodayTap) -> Unit,
    val skip: (PathStop) -> Unit,
    val openMission: (MissionOpens) -> Unit,
    val prepare: () -> Unit,
    val navigate: (AppRoute) -> Unit,
)

@Composable
fun TodayGoalPage(
    read: TodayRead.Day,
    today: Resource<TodayRead>,
    switching: Boolean,
    viewModel: TodayViewModel,
    skips: StopSkipViewModel,
    navigator: AppNavigator,
    padding: PaddingValues,
    buddy: BuddyLook,
    buddyName: String,
    snackbars: AppSnackbars,
    refreshIfChanged: suspend () -> Boolean,
    refreshIfLessonsMoved: suspend (Set<UUID>) -> Unit,
    openStep: (MissionTarget) -> Unit,
    practice: @Composable () -> Unit = {},
    language: LoadState<LanguageToday>? = null,
    onboarding: OnboardingStore? = null,
    weeklyRecap: Resource<WeeklyRecap>? = null,
    loadLesson: suspend (String) -> Unit = {},
    /** Whose plan the goal is, when a company's. */
    company: LearnerSummaryCompany? = null,
    /** Something new from a brand the learner follows. */
    news: FollowedBrand? = null,
    onOpenNews: (FollowedBrand) -> Unit = {},
    /** The page Today offers to fill; null without an account. */
    page: PageOffer? = null,
) {
    val poll =
        pollWhile(
            active = (read.next as? GoalNextView.Preparing)?.writing == true,
            read = today,
            context = read.today.goal.id to read.week.today,
            poll = refreshIfChanged,
        )
    val model = remember(read, poll.stalled) { TodayModel(read, poll.stalled) }
    if (!switching && !navigator.isTaskOpen) {
        // Each read of the day follows what can change a lesson's opening screens: a new day, a lesson finished, a Review.
        LaunchedEffect(model.writtenLessons, read) {
            model.writtenLessons.forEach { id -> launch { loadLesson(id) } }
        }
    }
    val beingWritten = model.lessonsBeingWritten
    WhileShown(active = beingWritten.isNotEmpty(), key = beingWritten) {
        while (true) {
            delay(LESSON_CHECK_INTERVAL)
            refreshIfLessonsMoved(beingWritten)
        }
    }
    // New lessons the learner asked for are written in the background; Today reads itself again until they're in.
    LaunchedEffect(model.goalId, read.today.rebuild == Today.Rebuild.PREPARING) {
        while (read.today.rebuild == Today.Rebuild.PREPARING) {
            delay(PLAN_REBUILD_REFRESH)
            today.refresh()
        }
    }
    ReadAgainWhenLessonsReturn(model.allowance?.limit, today)
    val fresh by today.freshState.collectAsStateWithLifecycle()
    val activity = LocalActivity.current
    DisposableEffect(viewModel, read.noticeVisit()) { onDispose { if (activity?.isChangingConfigurations != true) viewModel.endVisit() } }
    // In the app's snackbars, since the save it reports can end after a recreated window took this one's place.
    ActOn(viewModel.examOverFailure) { snackbars.show(R.string.today_save_failed) }
    StopSkipVisit(skips, snackbars)
    // A skip that ended the block tells its story; any other already shows what's next.
    ActOn(skips.skipped) { left -> left.story?.let(navigator::open) }
    TrackShown(AnalyticsEvent.TodayViewed)
    val scope = rememberCoroutineScope()
    var pulled by remember { mutableStateOf(false) }
    val list = rememberLazyListState()
    val sheets = rememberTodaySheets(model)
    val ticks =
        key(model.goalId) {
            TodayNoticeTicks(
                rememberExamChoicePicks(read.today.examChoice),
                rememberExamChecklist(
                    read.today.exam
                        ?.checklist
                        .orEmpty(),
                ),
            )
        }
    val actions =
        remember(viewModel, skips, navigator, model, switching) {
            val idle = { !switching && !skips.busy }
            TodayActions(
                canStart = { idle() && viewModel.pending == null },
                start = { stop, tap -> if (idle()) viewModel.start(model, stop, tap) },
                skip = { stop ->
                    if (idle() && viewModel.pending == null) skips.skip(stop.ref(model.goalId), stop.kind, StopSkipSurface.Today)
                },
                openMission = { opens ->
                    if (opens is MissionOpens.Stop) {
                        if (idle()) viewModel.openMission(model, opens.stop)
                    } else {
                        opens.page(model.goalId.toString())?.let(navigator::open)
                    }
                },
                prepare = {
                    if (idle()) {
                        if (poll.stalled) poll.restart()
                        viewModel.prepare(read)
                    }
                },
                navigate = navigator::open,
            )
        }

    PullToRefreshBox(
        isRefreshing = pulled,
        onRefresh = {
            pulled = true
            scope.launch {
                today.refresh()
                pulled = false
                poll.restart()
            }
        },
        modifier = Modifier.fillMaxSize().padding(padding),
    ) {
        val aside =
            TodayAsideState(
                buddy = buddy,
                buddyName = buddyName,
                practice = practice,
                notice = { layout, onDismissed ->
                    TodayNotice(
                        TodayNoticeState(
                            read,
                            fresh is LoadState.Loaded || fresh is LoadState.Failed,
                            viewModel,
                            navigator::open,
                            language?.value,
                            onboarding,
                            ticks,
                        ),
                        layout,
                        onDismissed = onDismissed,
                    )
                    if (onboarding != null) UnfinishedGoal(onboarding, navigator::open)
                },
                sheets = sheets,
                canStart = actions.canStart,
                onMission = actions.openMission,
                pending = { viewModel.pending },
                failed = { viewModel.failed },
                navigate = navigator::open,
                page = page,
                missions =
                    OnboardingMissionActions(
                        open = openStep,
                        skip = viewModel::skipMissions,
                        restore = viewModel::restoreMission,
                        busy = switching || viewModel.changingMissions,
                        failed = viewModel.missionsFailed,
                        visit = viewModel.missionsVisit,
                    ),
                weeklyRecap = weeklyRecap,
            )

        TodayOnboardingMissionsSheet(model, aside)
        TodayPageMissionSheet(model, aside)

        // While a switch is on its way the page still shows the previous goal; a tap would open its lesson.
        PageWithSupportingPane(
            supportingPane = { TodayAsidePane(model, aside) },
            modifier = Modifier.alpha(if (switching) SWITCHING_ALPHA else 1f),
        ) { beside ->
            val noteRoom = rememberBarNoteRoom(list)
            val noteModifier = Modifier.pageItem()
            TrackBarEdge(list)
            Column(Modifier.fillMaxSize()) {
                LazyColumn(
                    modifier = Modifier.weight(1f).fillMaxWidth().barNoteViewport(noteRoom),
                    state = list,
                    horizontalAlignment = if (beside) Alignment.Start else Alignment.CenterHorizontally,
                    contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp + noteRoom.height),
                ) {
                    todayNext(model, viewModel, actions, company)
                    // Under the block, since it's never next.
                    news?.let { brand ->
                        item(key = "brand-news", contentType = "brand-news") {
                            FollowedBrandRow(brand, Modifier.pageRow().padding(top = 20.dp)) { onOpenNews(brand) }
                        }
                    }

                    if (!beside) {
                        item(key = "aside", contentType = "aside") {
                            TodayAside(model, aside, beside = false, modifier = Modifier.pageItem().padding(top = 28.dp))
                        }
                    }
                    barNoteInPage(noteRoom, noteModifier)
                }

                TodayActionBar(model, viewModel, skips.busy, actions, beside, noteRoom)
            }
        }
    }
}

private val LESSON_CHECK_INTERVAL = 5.seconds

/**
 * Main's `useRereadWhenLessonsReturn`: at the cap, Today is read again once when the next free lesson comes back, so
 * the limit's row, the lesson's lock and Start change together. A read that still names the same moment doesn't ask again.
 */
@Composable
private fun ReadAgainWhenLessonsReturn(
    limit: Limit.Reached?,
    today: Resource<TodayRead>,
) {
    val returned = limitLifted(limit)
    LaunchedEffect(returned, limit?.availableAt) { if (returned) today.refresh() }
}

/** Nothing cached yet: the page's title, and a quiet sign it's on its way. */
@Composable
internal fun TodayPlaceholder(padding: PaddingValues) {
    TodayPage(padding) {
        TodayPageHeader(stringResource(R.string.today_title))
        Box(Modifier.fillMaxWidth().padding(top = 32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    }
}

/** Each item reads as one centered column of main's page width, whatever the window. */
@Composable
internal fun Modifier.pageItem(): Modifier = widthIn(max = PAGE_WIDTH).fillMaxWidth().padding(horizontal = pageMargin())

/** A `ListRow` on the page: as wide as [pageItem]'s column with its margin, which the row insets itself. */
@Composable
internal fun Modifier.pageRow(): Modifier = widthIn(max = PAGE_WIDTH).fillMaxWidth().padding(horizontal = pageListMargin())

private const val SWITCHING_ALPHA = 0.6f
