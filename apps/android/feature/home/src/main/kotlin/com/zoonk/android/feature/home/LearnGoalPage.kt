package com.zoonk.android.feature.home

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Box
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
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.FollowedBrandRow
import com.zoonk.android.feature.exam.rememberExamChecklist
import com.zoonk.android.feature.missions.MissionTarget
import com.zoonk.android.feature.missions.OnboardingMissionActions
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopSkipSurface
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.StopSkipVisit
import com.zoonk.android.feature.session.page
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.stages.PLAN_REBUILD_REFRESH
import com.zoonk.android.feature.stages.WhileShown
import com.zoonk.android.feature.stages.rememberExamChoicePicks
import com.zoonk.android.feature.subscription.shownAllowance
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.Learn
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.LessonGenerationStatus
import com.zoonk.api.models.WeeklyRecap
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/** What Learn shows of a goal, worked out once per read. */
internal class LearnModel(
    val read: LearnRead.Day,
    /** A connection failure lets the learner ask again. */
    waitEnded: Boolean = false,
    val picked: com.zoonk.api.models.PickedStage? = null,
) {
    val learn = read.learn
    val goalId: UUID = learn.goal.id

    /** The next lessons are being made ready now. */
    val preparing = (read.next as? GoalNextView.Preparing)?.writing == true && !waitEnded

    val pageMission = learn.pageMission?.known()

    /** The free lessons left, from three left; null for a learner with no cap to plan around. */
    val allowance = learn.allowance.shownAllowance(AllowanceItem.Kind.LESSON_START)

    fun isLocked(stop: PathStop): Boolean = stop.hold != null

    fun writtenLesson(stop: PathStop): String? {
        val id = stop.lessonId?.toString() ?: return null
        return id.takeIf {
            stop.kind == StopKind.Lesson && stop.canStart && !isLocked(stop) && !stop.writing &&
                (picked?.lessonStatus ?: learn.lessonStatus)[id] == LessonGenerationStatus.READY
        }
    }

    val writtenLessons = if (picked == null) read.next.rows.mapNotNull(::writtenLesson) else emptyList()

    val lessonsBeingWritten: Set<UUID> =
        read.next.rows
            .filter { it.writing && !it.isOver }
            .mapNotNull { it.lessonId }
            .toSet()
}

/** Where Learn's taps lead; none does anything while a goal switch is on its way. */
internal class LearnActions(
    val canStart: () -> Boolean,
    val start: (PathStop, LearnTap) -> Unit,
    val skip: (PathStop) -> Unit,
    val openMission: (MissionOpens) -> Unit,
    val prepare: () -> Unit,
    val navigate: (AppRoute) -> Unit,
)

@Composable
fun LearnGoalPage(
    read: LearnRead.Day,
    learn: Resource<LearnRead>,
    switching: Boolean,
    viewModel: LearnViewModel,
    skips: StopSkipViewModel,
    navigator: AppNavigator,
    padding: PaddingValues,
    buddy: BuddyLook,
    buddyName: String,
    snackbars: AppSnackbars,
    refreshIfChanged: suspend () -> Boolean,
    refreshIfLessonsMoved: suspend (Set<UUID>) -> Unit,
    openStep: (MissionTarget) -> Unit,
    picked: Resource<com.zoonk.api.models.PickedStage>? = null,
    language: LoadState<LanguageToday>? = null,
    onboarding: OnboardingStore? = null,
    weeklyRecap: Resource<WeeklyRecap>? = null,
    loadLesson: suspend (String) -> Unit = {},
    /** Whose plan the goal is, when a company's. */
    company: LearnerSummaryCompany? = null,
    /** Something new from a brand the learner follows. */
    news: FollowedBrand? = null,
    onOpenNews: (FollowedBrand) -> Unit = {},
    /** The page Learn offers to fill; null without an account. */
    page: PageOffer? = null,
) {
    val poll =
        pollWhile(
            active = (read.next as? GoalNextView.Preparing)?.writing == true,
            read = learn,
            context = read.learn.goal.id to read.week.today,
            poll = refreshIfChanged,
        )
    val pickedState = picked?.collectShown()?.value
    val stage = pickedState?.value
    val model = remember(read, poll.stalled, stage) { LearnModel(read, poll.stalled, stage) }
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
    // New lessons the learner asked for are written in the background; Learn reads itself again until they're in.
    LaunchedEffect(model.goalId, read.learn.rebuild == Learn.Rebuild.PREPARING) {
        while (read.learn.rebuild == Learn.Rebuild.PREPARING) {
            delay(PLAN_REBUILD_REFRESH)
            learn.refresh()
        }
    }
    ReadAgainWhenLessonsReturn(model.allowance?.limit, learn)
    val fresh by learn.freshState.collectAsStateWithLifecycle()
    val activity = LocalActivity.current
    DisposableEffect(viewModel, read.noticeVisit()) { onDispose { if (activity?.isChangingConfigurations != true) viewModel.endVisit() } }
    // In the app's snackbars, since the save it reports can end after a recreated window took this one's place.
    ActOn(viewModel.examOverFailure) { snackbars.show(R.string.learn_save_failed) }
    StopSkipVisit(skips, snackbars)
    // A skip that ended the block tells its story; any other already shows what's next.
    ActOn(skips.skipped) { left -> left.story?.let(navigator::open) }
    if (picked == null) TrackShown(AnalyticsEvent.LearnViewed)
    val scope = rememberCoroutineScope()
    var pulled by remember { mutableStateOf(false) }
    val list = rememberLazyListState()
    val sheets = rememberLearnSheets(model)
    val ticks =
        key(model.goalId) {
            LearnNoticeTicks(
                rememberExamChoicePicks(read.learn.examChoice),
                rememberExamChecklist(
                    read.learn.exam
                        ?.checklist
                        .orEmpty(),
                ),
            )
        }
    val actions =
        remember(viewModel, skips, navigator, model, switching, learn) {
            val idle = { !switching && !skips.busy }
            LearnActions(
                canStart = { idle() && viewModel.pending == null },
                start = { stop, tap -> if (idle()) viewModel.start(model, stop, tap) },
                skip = { stop ->
                    if (idle() && viewModel.pending == null) {
                        skips.skip(stop.ref(model.goalId), stop.kind, StopSkipSurface.Learn(learn), topic = stop.canSkipTopic)
                    }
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
                learn.refresh()
                picked?.refresh()
                pulled = false
                poll.restart()
            }
        },
        modifier = Modifier.fillMaxSize().padding(padding),
    ) {
        val aside =
            LearnAsideState(
                buddy = buddy,
                buddyName = buddyName,
                unfinished = { if (onboarding != null) UnfinishedGoal(onboarding, navigator::open) },
                notice = { onDismissed ->
                    LearnNotice(
                        LearnNoticeState(
                            read,
                            fresh is LoadState.Loaded || fresh is LoadState.Failed,
                            viewModel,
                            navigator::open,
                            onboarding,
                            ticks,
                        ),
                        onDismissed = onDismissed,
                    )
                },
                pronunciation = language?.value?.pronunciation,
                sheets = sheets,
                actions = actions,
                pending = { viewModel.pending },
                failed = { viewModel.failed },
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

        LearnOnboardingMissionsSheet(model, aside)
        LearnPageMissionSheet(model, aside)

        // While a switch is on its way the page still shows the previous goal; a tap would open its lesson.
        PageWithSupportingPane(
            supportingPane = { LearnAsidePane(model, aside) },
            modifier = Modifier.alpha(if (switching) SWITCHING_ALPHA else 1f),
        ) { beside ->
            TrackBarEdge(list)
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                state = list,
                horizontalAlignment = Alignment.CenterHorizontally,
                contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp),
            ) {
                if (picked != null && stage == null) {
                    item(key = "loading", contentType = "load") {
                        if (pickedState is LoadState.Failed) {
                            com.zoonk.android.ui.components
                                .LoadFailedMessage(onRetry = { scope.launch { picked.refresh() } })
                        } else {
                            CircularProgressIndicator()
                        }
                    }
                } else {
                    item(key = "stage", contentType = "stage") {
                        LearnStage(model, viewModel, actions, skips.busy, buddy, ticks, company)
                    }
                }
                if (picked != null) {
                    item(key = "back", contentType = "back") { BackToStage(model, actions) }
                } else {
                    item(key = "list", contentType = "list") {
                        LearnList(model, aside, beside, Modifier.pageItem().padding(top = 12.dp))
                    }
                    news?.takeIf { read.learn.quiet == null }?.let { brand ->
                        item(key = "brand-news", contentType = "brand-news") {
                            FollowedBrandRow(brand, Modifier.pageRow().padding(top = 20.dp)) { onOpenNews(brand) }
                        }
                    }
                }
            }
        }
    }
}

private val LESSON_CHECK_INTERVAL = 5.seconds

/**
 * Main's `useRereadWhenLessonsReturn`: at the cap, Learn is read again once when the next free lesson comes back, so
 * the limit's row, the lesson's lock and Start change together. A read that still names the same moment doesn't ask again.
 */
@Composable
private fun ReadAgainWhenLessonsReturn(
    limit: Limit.Reached?,
    learn: Resource<LearnRead>,
) {
    val returned = limitLifted(limit)
    LaunchedEffect(returned, limit?.availableAt) { if (returned) learn.refresh() }
}

/** Nothing cached yet: the page's title, and a quiet sign it's on its way. */
@Composable
internal fun LearnPlaceholder(padding: PaddingValues) {
    LearnPage(padding) {
        LearnPageHeader(stringResource(R.string.learn_title))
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
