package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.language.LanguageUnitScreen
import com.zoonk.android.feature.mindmaps.ChapterMindMapRow
import com.zoonk.android.feature.mindmaps.chapterMindMapShown
import com.zoonk.android.feature.plan.CloserRow
import com.zoonk.android.feature.plan.closerKind
import com.zoonk.android.feature.plan.closerState
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LessonList
import com.zoonk.android.ui.components.LessonPlan
import com.zoonk.android.ui.components.LessonSummaries
import com.zoonk.android.ui.components.LessonSummary
import com.zoonk.android.ui.components.LessonsMeter
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListedLesson
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.TestOutRow
import com.zoonk.android.ui.components.everyLessonDone
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.components.planLessons
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ChapterLessonChange
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MapSkill
import com.zoonk.api.models.PathChapterLesson
import com.zoonk.api.models.PathGoalChapter
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun ChapterScreen(
    route: AppRoute.Chapter,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val chapterId = runCatching { UUID.fromString(route.chapterId) }.getOrNull()

    WithPlanGoal(app.learnerSummary.summary, navigator) { goal ->
        when {
            chapterId == null -> {
                PageScaffold(onBack = { navigator.back() }) {
                    NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(it))
                }
            }

            // A language's chapters are its units: drawn here too, as main does, so a link never redirects.
            goal.kind == LearnerSummaryGoal.Kind.LANGUAGE -> {
                LanguageUnitScreen(AppRoute.LanguageUnit(route.chapterId), app, navigator)
            }

            else -> {
                val key = ChapterKey(goal.id, chapterId)
                val report =
                    rememberReportProblem(
                        app,
                        FeedbackTarget(
                            screen = "chapter",
                            contentKind = FeedbackSubmissionContext.ContentKind.CHAPTER,
                            contentId = chapterId,
                        ),
                    )

                ChapterContent(
                    key = key,
                    store = app.goalContent,
                    navigator = navigator,
                    menu = { ReportProblemMenu(report) },
                    ask = { TutorAskButton(TutorScope.Chapter(route.chapterId), app, navigator) },
                    mindMap = { ChapterMapSlot(chapterMindMapShown(key, app)) { ChapterMindMapRow(key, app, navigator::open, it) } },
                )
            }
        }
    }
}

/** The chapter's map row, and whether it shows one: it sits in "For reference", wherever that section is. */
internal class ChapterMapSlot(
    val shown: Boolean,
    val row: @Composable (Modifier) -> Unit,
)

@Composable
internal fun ChapterContent(
    key: ChapterKey,
    store: GoalContentStore,
    navigator: AppNavigator,
    menu: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
    mindMap: @Composable () -> ChapterMapSlot? = { null },
) {
    val resource = store.chapter[key]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val back: () -> Unit = { navigator.back() }

    ResourceScaffold(
        state,
        onBack = back,
        onRetry = { scope.launch { resource.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { value ->
        val practice = viewModel(key = "chapter-${key.goalId}-${key.chapterId}") { ChapterViewModel(store, key) }
        VisitOf(practice.visit)
        ActOn(practice.opened, navigator::open)

        ChapterPage(
            chapter = value,
            practice = practice.state,
            menu = menu,
            ask = ask,
            mindMap = mindMap(),
            actions =
                ChapterActions(
                    back = back,
                    openLesson = { navigator.open(AppRoute.Lesson(it.toString())) },
                    testOut = { navigator.open(AppRoute.TestOut(chapterId = key.chapterId.toString())) },
                    practice = practice::practice,
                    changeLessons = practice::changeLessons,
                    openChapter = { navigator.open(AppRoute.Chapter(it.toString())) },
                ),
        )
    }
}

internal data class ChapterActions(
    val back: () -> Unit,
    val openLesson: (UUID) -> Unit,
    val testOut: () -> Unit,
    val practice: () -> Unit,
    val openChapter: (UUID) -> Unit = {},
    val changeLessons: (String) -> Unit = {},
)

internal data class PracticeState(
    val running: Boolean = false,
    val outcome: PracticeOutcome? = null,
    val changing: Boolean = false,
    val changeFailed: Boolean = false,
)

internal class ChapterViewModel(
    private val store: GoalContentStore,
    private val key: ChapterKey,
) : ViewModel() {
    /** The chapter's visit: a practice opens, or says it can't, only on it. */
    val visit = Visit()

    /** Where the practice opens, for the chapter's frame to open. */
    val opened = visit.outcome<AppRoute>()

    private val said = visit.outcome<PracticeOutcome>()

    private var running by mutableStateOf(false)

    /** Running, or what the practice said on this visit (nothing to practice, or a failure). */
    val state get() = PracticeState(running, said.value, changing, changeFailed.value == true)

    private var changing by mutableStateOf(false)
    private val changeFailed = visit.outcome<Boolean>()

    fun changeLessons(quote: String) {
        if (changing) return
        changing = true
        changeFailed.clear()
        val started = visit.number
        viewModelScope.launch {
            if (store.changeLessons(key, quote) is MutationResult.Failed) changeFailed.send(started, true)
            changing = false
        }
    }

    fun practice() {
        if (running) return
        running = true
        said.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val outcome = store.practice(key)) {
                is PracticeOutcome.Opened -> {
                    opened.send(started, outcome.route)
                }

                PracticeOutcome.NothingToPractice, PracticeOutcome.Failed -> {
                    said.send(started, outcome)
                }

                null -> {}
            }
            running = false
        }
    }
}

@Composable
internal fun ChapterPage(
    chapter: PathGoalChapter,
    practice: PracticeState,
    actions: ChapterActions,
    menu: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
    mindMap: ChapterMapSlot? = null,
) {
    val shownMap = mindMap?.takeIf { it.shown }
    val lessons = remember(chapter.lessons) { chapter.lessons.map { it.listed() } }
    val next = chapter.lessons.firstOrNull { it.state == PathChapterLesson.State.NEXT }
    val finished = lessons.everyLessonDone()
    val nextChapter = chapter.nextChapterId

    DetailPage(
        title = chapter.chapter.title,
        onBack = actions.back,
        hero = { ChapterHero(chapter, lessons) },
        ask = ask,
        menu = menu,
        action =
            when {
                finished -> { modifier ->
                    FinishedActions(
                        nextLabel = stringResource(R.string.goalcontent_next_chapter),
                        practicing = practice.running,
                        onPractice = actions.practice,
                        onNext = nextChapter?.let { { actions.openChapter(it) } },
                        modifier = modifier,
                    )
                }

                next != null -> { modifier ->
                    ContinueButton(started = lessons.any { it.done }, onClick = { actions.openLesson(next.lessonId) }, modifier)
                }

                else -> null
            },
        aside = {
            ChapterPractice(chapter, practice, actions, finished)
            ChapterReference(chapter, shownMap, mapFirst = true)
        },
    ) { asideBeside ->
        if (lessons.isNotEmpty()) {
            item(key = "lessons", contentType = "lessons") {
                Column(Modifier.padding(top = DETAIL_GAP)) {
                    LessonList(
                        lessons,
                        upNext = true,
                        onOpen = actions.openLesson,
                        after = { id ->
                            chapter.closers
                                .filter { it.afterLessonId == id }
                                .map { closer -> @Composable { CloserRow(closerKind(closer.kind.value), closerState(closer.state.value)) } }
                        },
                    )
                    chapter.lessonChange?.let { LessonPlanAction(it, false, practice, actions.changeLessons) }
                }
            }
        }

        if (!asideBeside) {
            item(
                key = "practice",
                contentType = "practice",
            ) { ChapterPractice(chapter, practice, actions, finished, Modifier.padding(top = DETAIL_GAP)) }
            item(key = "reference", contentType = "reference") { ChapterReference(chapter, shownMap, Modifier.padding(top = DETAIL_GAP)) }
        }
    }
}

private fun PathChapterLesson.listed() =
    ListedLesson(
        id = lessonId,
        title = title,
        minutes = minutes.toInt(),
        done = state == PathChapterLesson.State.DONE,
        next = state == PathChapterLesson.State.NEXT,
        plan = plan.listed(),
        goalConnection = goalConnection,
    )

private fun PathChapterLesson.Plan.listed() =
    when (this) {
        PathChapterLesson.Plan.NOT_PLANNED -> LessonPlan.NotPlanned
        else -> LessonPlan.Planned
    }

@Composable
private fun ChapterHero(
    chapter: PathGoalChapter,
    lessons: List<ListedLesson>,
) {
    val number = formatNumber(chapter.chapter.position.toDouble(), currentLocale())

    DetailHero {
        Text(
            text = chapter.chapter.title,
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.headlineMedium,
        )
        LessonsMeter(lessons, place = stringResource(R.string.goalcontent_chapter_number, number), modifier = Modifier.padding(top = 12.dp))
    }
}

@Composable
private fun ChapterPractice(
    chapter: PathGoalChapter,
    practice: PracticeState,
    actions: ChapterActions,
    finished: Boolean,
    modifier: Modifier = Modifier,
) {
    val canTestOut = chapter.testOut.available
    // A finished chapter's bar offers practice itself.
    val mistakes = !finished && chapter.mistakes.open > 0
    if (!canTestOut && !mistakes) return

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.goalcontent_practice), Modifier.padding(horizontal = LIST_ITEM_INSET))
        Column {
            if (canTestOut) TestOutRow(title = chapter.chapter.title, onOpen = actions.testOut)
            if (mistakes) {
                if (canTestOut) ListDivider()
                PracticeChapterRow(practice, onPractice = actions.practice)
            }
        }
    }
}

@Composable
internal fun PracticeChapterRow(
    practice: PracticeState,
    onPractice: () -> Unit,
) {
    ListRow(
        headline = {
            Text(
                stringResource(R.string.goalcontent_practice_chapter),
                color = if (practice.running) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified,
            )
        },
        onClick = onPractice,
        busy = practice.running,
        leading = { KindDot(LearnKind.Practice) },
    )
    practiceMessage(practice.outcome)?.let {
        if (practice.outcome == PracticeOutcome.Failed) {
            com.zoonk.android.ui.components
                .InlineFailure(it, Modifier.padding(horizontal = LIST_ITEM_INSET).padding(bottom = 12.dp))
        } else {
            Text(
                it,
                Modifier.padding(horizontal = LIST_ITEM_INSET).padding(bottom = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun practiceMessage(outcome: PracticeOutcome?): String? =
    when (outcome) {
        PracticeOutcome.NothingToPractice -> stringResource(R.string.goalcontent_practice_nothing)
        PracticeOutcome.Failed -> stringResource(R.string.goalcontent_practice_failed)
        is PracticeOutcome.Opened, null -> null
    }

/**
 * What the chapter leaves to look back at: its skills and their summaries, and its map. As main, the map leads only
 * beside the page ([mapFirst]), where it stands in for main's picture.
 */
@Composable
private fun ChapterReference(
    chapter: PathGoalChapter,
    mindMap: ChapterMapSlot?,
    modifier: Modifier = Modifier,
    mapFirst: Boolean = false,
) {
    val hasSummary = chapter.skills.isNotEmpty() || chapter.summaries.isNotEmpty()
    if (mindMap == null && !hasSummary) return

    var expanded by rememberSaveable { mutableStateOf(false) }

    Column(modifier) {
        SectionHeader(
            stringResource(R.string.goalcontent_for_reference),
            Modifier.padding(horizontal = PAGE_PADDING).padding(bottom = 12.dp),
        )
        val map = mindMap?.row
        if (mapFirst && map != null) map(Modifier)
        if (hasSummary) {
            if (mapFirst && map != null) ListDivider()
            ChapterSummary(chapter, expanded) { expanded = it }
        }
        if (!mapFirst && map != null) {
            if (hasSummary) ListDivider()
            map(Modifier)
        }
    }
}

@Composable
private fun ChapterSummary(
    chapter: PathGoalChapter,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
) {
    DisclosureRow(
        stringResource(R.string.goalcontent_chapter_summary),
        expanded = expanded,
        onExpandedChange = onExpandedChange,
        // Main's lucide NotebookText; Apple's text.book.closed.
        leading = { MarkIcon(R.drawable.ic_book_2) },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            if (chapter.skills.isNotEmpty()) {
                Column {
                    SectionLabel(stringResource(R.string.goalcontent_skills), Modifier.padding(bottom = 4.dp))
                    chapter.skills.forEach { SkillRow(it) }
                }
            }
            LessonSummaries(chapter.summaries.map { LessonSummary(it.title, it.ideas) })
        }
    }
}

@Composable
private fun SkillRow(skill: MapSkill) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(markSize()), contentAlignment = Alignment.Center) { SkillDot(skill.state) }
        Text(skill.name, modifier = Modifier.weight(1f).alignByBaseline(), style = MaterialTheme.typography.bodyMedium)
        Text(
            modifier = Modifier.alignByBaseline(),
            text = if (skill.fading) stringResource(R.string.goalcontent_to_review) else skillStateLabel(skill.state),
            color = if (skill.fading) MaterialTheme.zoonk.warningText else MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Mastered blue, solid in ink, learning a blue ring (on its way), new faint: the words say the same. */
@Composable
private fun SkillDot(state: MapSkill.State) {
    val modifier = Modifier.size(8.dp)
    val tertiary = MaterialTheme.colorScheme.tertiary
    when (state) {
        MapSkill.State.UNKNOWN_DEFAULT_OPEN_API -> Unit
        MapSkill.State.MASTERED -> FilledDot(tertiary, modifier)
        MapSkill.State.SOLID -> FilledDot(MaterialTheme.colorScheme.onSurface, modifier)
        MapSkill.State.LEARNING -> Box(modifier.border(1.5.dp, tertiary, CircleShape))
        MapSkill.State.NEW -> FilledDot(MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = NEW_ALPHA), modifier)
    }
}

@Composable
private fun skillStateLabel(state: MapSkill.State): String {
    return stringResource(
        when (state) {
            MapSkill.State.UNKNOWN_DEFAULT_OPEN_API -> return ""
            MapSkill.State.LEARNING -> R.string.goalcontent_skill_learning
            MapSkill.State.SOLID -> R.string.goalcontent_skill_solid
            MapSkill.State.MASTERED -> R.string.goalcontent_skill_mastered
            MapSkill.State.NEW -> R.string.goalcontent_new
        },
    )
}

private const val NEW_ALPHA = 0.4f

@Composable
internal fun LessonPlanAction(
    change: ChapterLessonChange,
    unit: Boolean,
    state: PracticeState,
    onChange: (String) -> Unit,
) {
    val undo = change.kind == ChapterLessonChange.Kind.UNDO
    val placement =
        when {
            undo -> R.string.plan_lessons_added
            change.placement == ChapterLessonChange.Placement.PLAN -> R.string.plan_end_of_plan
            unit -> R.string.plan_end_of_unit
            else -> R.string.plan_end_of_chapter
        }
    val count = change.count.toInt()
    ListRow(
        headline = { Text(pluralStringResource(R.plurals.plan_effect_lessons_added, count, count)) },
        supporting = { Text(stringResource(placement)) },
        trailing = {
            OutlinedButton(
                onClick = { onChange(change.quote) },
                busy = state.changing,
                size = ButtonSize.Small,
                leadingIcon = { ButtonIcon(if (undo) R.drawable.ic_undo else R.drawable.ic_playlist_add) },
            ) {
                Text(stringResource(if (undo) R.string.plan_undo else R.string.plan_add_lessons))
            }
        },
    )
    if (state.changeFailed) {
        com.zoonk.android.ui.components.InlineFailure(
            stringResource(R.string.plan_save_failed),
            Modifier.padding(horizontal = LIST_ITEM_INSET),
        )
    }
}
