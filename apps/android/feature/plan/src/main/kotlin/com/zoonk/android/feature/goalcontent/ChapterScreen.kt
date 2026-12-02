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
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.language.LanguageUnitScreen
import com.zoonk.android.feature.mindmaps.ChapterMindMapRow
import com.zoonk.android.feature.mindmaps.chapterMindMapShown
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.Facts
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LessonList
import com.zoonk.android.ui.components.LessonPlan
import com.zoonk.android.ui.components.LessonProgress
import com.zoonk.android.ui.components.LessonSummaries
import com.zoonk.android.ui.components.LessonSummary
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListedLesson
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.TestOutRow
import com.zoonk.android.ui.components.TestOutScope
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.components.planLessons
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ChapterLesson
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.GoalChapter
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MapSkill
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
                    testOut = { navigator.open(AppRoute.TestOut(key.chapterId.toString())) },
                    practice = practice::practice,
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
)

internal data class PracticeState(
    val running: Boolean = false,
    val outcome: PracticeOutcome? = null,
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
    val state get() = PracticeState(running, said.value)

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
    chapter: GoalChapter,
    practice: PracticeState,
    actions: ChapterActions,
    menu: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
    mindMap: ChapterMapSlot? = null,
) {
    val shownMap = mindMap?.takeIf { it.shown }
    val lessons = remember(chapter.lessons) { chapter.lessons.map { it.listed() } }
    val next = chapter.lessons.firstOrNull { it.state == ChapterLesson.State.NEXT }
    val finished = lessons.planLessons().let { planned -> planned.isNotEmpty() && planned.all { it.done } }
    val nextChapter = chapter.nextChapterId

    DetailPage(
        title = chapter.chapter.title,
        onBack = actions.back,
        hero = { ChapterHero(chapter) },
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
                        main = modifier,
                    )
                }

                next != null -> { modifier ->
                    ContinueButton(started = lessons.any { it.done }, onClick = { actions.openLesson(next.lessonId) }, modifier)
                }

                else -> null
            },
        aside = {
            ChapterProgress(lessons.planLessons())
            ChapterPractice(chapter, practice, actions)
            ChapterReference(chapter, shownMap, mapFirst = true)
        },
    ) { asideBeside ->
        if (lessons.isNotEmpty()) {
            item(key = "lessons", contentType = "lessons") {
                LessonList(lessons, upNext = true, onOpen = actions.openLesson, modifier = Modifier.padding(top = SECTION_GAP))
            }
        }

        if (!asideBeside) {
            item(
                key = "practice",
                contentType = "practice",
            ) { ChapterPractice(chapter, practice, actions, Modifier.padding(top = SECTION_GAP)) }
            item(key = "reference", contentType = "reference") { ChapterReference(chapter, shownMap, Modifier.padding(top = SECTION_GAP)) }
        }
    }
}

private fun ChapterLesson.listed() =
    ListedLesson(
        id = lessonId,
        title = title,
        minutes = minutes.toInt(),
        done = state == ChapterLesson.State.DONE,
        next = state == ChapterLesson.State.NEXT,
        plan = plan.listed(),
    )

private fun ChapterLesson.Plan.listed() =
    when (this) {
        ChapterLesson.Plan.SET_ASIDE -> LessonPlan.SetAside
        ChapterLesson.Plan.NOT_PLANNED -> LessonPlan.NotPlanned
        else -> LessonPlan.Planned
    }

@Composable
private fun ChapterHero(chapter: GoalChapter) {
    val locale = currentLocale()
    val lessons = chapter.lessons
    val number = formatNumber(chapter.chapter.position.toDouble(), locale)
    val minutes = lessons.sumOf { it.minutes }.toInt()
    val counts =
        if (lessons.isEmpty()) {
            emptyList()
        } else {
            listOfNotNull(
                pluralStringResource(R.plurals.goalcontent_lesson_count, lessons.size, lessons.size),
                minutes.takeIf { it > 0 }?.let { formatMinutes(it, locale) },
            )
        }
    val facts = listOf(stringResource(R.string.goalcontent_chapter_number, number)) + counts

    DetailHero {
        Text(
            text = chapter.chapter.title,
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.headlineMedium,
        )
        Facts(facts)
    }
}

@Composable
private fun ChapterProgress(lessons: List<ListedLesson>) {
    if (lessons.isEmpty()) return

    val locale = currentLocale()

    AsideSection(
        title = stringResource(R.string.goalcontent_progress),
        detail =
            stringResource(
                R.string.goalcontent_count_of,
                formatNumber(lessons.count { it.done }.toDouble(), locale),
                formatNumber(lessons.size.toDouble(), locale),
            ),
    ) { LessonProgress(lessons, Modifier.padding(horizontal = PAGE_PADDING)) }
}

@Composable
private fun ChapterPractice(
    chapter: GoalChapter,
    practice: PracticeState,
    actions: ChapterActions,
    modifier: Modifier = Modifier,
) {
    val canTestOut = chapter.testOut.available
    val mistakes = chapter.mistakes.open > 0
    if (!canTestOut && !mistakes) return

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.goalcontent_practice), Modifier.padding(horizontal = LIST_ITEM_INSET))
        Column {
            if (canTestOut) TestOutRow(TestOutScope.Chapter, onOpen = actions.testOut)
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
    chapter: GoalChapter,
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
    chapter: GoalChapter,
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
