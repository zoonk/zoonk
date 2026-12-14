package com.zoonk.android.feature.catalog

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.layout.AnimatedPane
import androidx.compose.material3.adaptive.layout.ListDetailPaneScaffold
import androidx.compose.material3.adaptive.layout.PaneAdaptedValue
import androidx.compose.material3.adaptive.layout.ThreePaneScaffoldValue
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.search.SearchAction
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterList
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadMoreFooter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.SubjectLabel
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageDirective
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CourseCategoryCounts
import com.zoonk.api.models.CourseResult
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import java.text.BreakIterator
import java.text.Collator
import java.util.Locale

/**
 * Main's `/courses`: the goal box, the categories and every course, a page at a time. A category
 * is the list's filter here, not a page of its own, so trying several never stacks up pages. Build
 * my plan reads the words at once, and goal setup opens on the draft it saved, already reading them.
 */
@Composable
fun CatalogScreen(
    route: AppRoute.Catalog,
    app: AppContainer,
    navigator: AppNavigator,
    catalog: CatalogStore = app.catalog,
) {
    val locale = currentLocale()
    val language = locale.language
    var category by rememberSaveable { mutableStateOf(route.category?.takeIf { Subject.of(it).label != null }) }
    val list = CourseList(language, category)
    val courses = catalog.courses[list]
    val counts = catalog.categoryCounts[language]
    val state by courses.collectShown()
    val countsState by counts.collectShown()
    val isRefreshing by courses.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)
    val categories = categoryLinks(countsState.value, category, locale)
    // Main's `hasCourses`: before the counts arrive, only a list that came back empty hides the line.
    val hasCourses = if (countsState.value != null) categories.first { it.selected }.count > 0 else state != LoadState.Empty
    val gridState = rememberSaveable(category, saver = LazyGridState.Saver) { LazyGridState() }
    val goal = rememberTextFieldState()
    val sender = viewModel(key = "catalog-goal") { GoalSenderViewModel(app.onboarding, app.analytics) }
    SentGoalOpens(sender, goal, navigator)
    val title = category?.let { stringResource(R.string.catalog_category_title, stringResource(Subject.of(it).label!!)) }

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(title ?: stringResource(R.string.catalog_title), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = { SearchAction() },
    ) { padding ->
        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = {
                scope.launch { courses.refresh() }
                scope.launch { counts.refresh() }
            },
            modifier = Modifier.fillMaxSize().padding(padding),
        ) {
            val grid = @Composable { withChips: Boolean, modifier: Modifier ->
                CourseGrid(
                    app = app,
                    catalog = catalog,
                    navigator = navigator,
                    list = list,
                    state = state,
                    gridState = gridState,
                    header = {
                        CatalogHeader(
                            title ?: stringResource(R.string.catalog_title),
                            subjectGoalExample(Subject.of(category)),
                            hasCourses,
                            goal,
                            isSending = sender.isSending,
                            onGoal = { sender.send(it, language) },
                            onPasteMaterial = { sender.pasteToStart(it, goal.text.toString()) },
                        ) {
                            GoalErrorAlert(
                                sender.error,
                                onCreateAccount = { navigator.open(AppRoute.Login) },
                                onOpenPlan = { navigator.open(AppRoute.Plan()) },
                                onSubscribe = { navigator.open(AppRoute.Subscription) },
                            )
                        }
                    },
                    chips = if (withChips) ({ CategoryChips(categories, onSelect = { category = it }) }) else null,
                    onRetry = { scope.launch { courses.refresh() } },
                    modifier = modifier,
                )
            }

            ListBeforeFold(
                list = {
                    CategoryList(
                        categories,
                        onSelect = { category = it },
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                    )
                },
                detail = { grid(false, Modifier) },
            ) {
                Row(Modifier.fillMaxSize()) {
                    if (wide) {
                        CategoryList(
                            categories,
                            onSelect = { category = it },
                            Modifier.width(240.dp + pageListMargin() * 2).verticalScroll(rememberScrollState()),
                        )
                    }

                    grid(!wide, Modifier.weight(1f))
                }
            }
        }
    }
}

/**
 * Across an unfolded book foldable's fold, [list] is the page before it and [detail] the page after
 * it, as Material's list and detail; [elsewhere] lays out every other window.
 */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
private fun ListBeforeFold(
    list: @Composable () -> Unit,
    detail: @Composable () -> Unit,
    elsewhere: @Composable () -> Unit,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.onPageSpan { span = it }) {
        val directive = pageDirective(maxWidth, span, panesTouch = true, atFoldOnly = true)

        if (directive.maxHorizontalPartitions > 1) {
            ListDetailPaneScaffold(
                directive = directive,
                value =
                    ThreePaneScaffoldValue(
                        primary = PaneAdaptedValue.Expanded,
                        secondary = PaneAdaptedValue.Expanded,
                        tertiary = PaneAdaptedValue.Hidden,
                    ),
                listPane = { AnimatedPane { list() } },
                detailPane = { AnimatedPane { detail() } },
            )
        } else {
            elsewhere()
        }
    }
}

internal data class CategoryLink(
    val key: String?,
    val label: String,
    val count: Long,
    val selected: Boolean,
)

/** Main lists a category only while it has courses, and the one being shown even when empty, by name. */
@Composable
private fun categoryLinks(
    counts: CourseCategoryCounts?,
    selected: String?,
    locale: Locale,
): List<CategoryLink> {
    val byKey = counts?.categories.orEmpty().associate { it.category.value to it.courseCount }
    val collator = remember(locale) { Collator.getInstance(locale) }
    val all = CategoryLink(null, stringResource(R.string.catalog_all), counts?.total ?: 0, selected == null)
    val subjects =
        Subject.entries
            .mapNotNull { subject -> subject.label?.let { subject to stringResource(it) } }
            .filter { (subject) -> (byKey[subject.key] ?: 0) > 0 || subject.key == selected }
            .sortedWith(compareBy(collator) { it.second })
            .map { (subject, label) -> CategoryLink(subject.key, label, byKey[subject.key] ?: 0, subject.key == selected) }

    return listOf(all) + subjects
}

@Composable
private fun CategoryList(
    categories: List<CategoryLink>,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    FilterList(
        categories.asTabs(),
        stringResource(R.string.catalog_categories),
        onSelect,
        modifier.padding(horizontal = pageListMargin(), vertical = 12.dp),
    )
}

@Composable
private fun List<CategoryLink>.asTabs(): List<FilterTab> =
    map { link -> FilterTab(link.key, link.label, link.count, link.selected, link.key?.let { { SubjectGlyph(Subject.of(it)) } }) }

/**
 * Main's catalog header: the page's title and its line, then the goal box with what went wrong
 * ([error]) under it. The goal is the screen's, so what the learner typed stays when a fold moves
 * the courses to their own page.
 */
@Composable
private fun CatalogHeader(
    title: String,
    @StringRes goalExample: Int,
    hasCourses: Boolean,
    goal: TextFieldState,
    isSending: Boolean,
    onGoal: (String) -> Unit,
    onPasteMaterial: (PastedMaterial) -> Boolean,
    error: @Composable () -> Unit,
) {
    Column(Modifier.padding(top = 8.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        PageHeader(
            title = title,
            supporting = stringResource(R.string.catalog_subtitle).takeIf { hasCourses },
            modifier = Modifier.padding(horizontal = pageMargin()).widthIn(max = COLUMN_WIDTH),
        )

        Column(
            Modifier.padding(horizontal = pageMargin()).widthIn(max = COLUMN_WIDTH),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            GoalBox(
                state = goal,
                onSubmit = onGoal,
                isSubmitting = isSending,
                onPasteMaterial = onPasteMaterial,
                placeholder = stringResource(goalExample),
            )
            error()
        }
    }
}

/**
 * Main's `getSubjectGoal`: the box's example is about the open subject, so a page of law courses never
 * suggests learning Spanish. With no subject open, main's Explore courses example.
 */
private fun subjectGoalExample(subject: Subject) =
    when (subject) {
        Subject.Arts -> R.string.catalog_goal_example_arts
        Subject.Business -> R.string.catalog_goal_example_business
        Subject.Communication -> R.string.catalog_goal_example_communication
        Subject.Culture -> R.string.catalog_goal_example_culture
        Subject.Economics -> R.string.catalog_goal_example_economics
        Subject.Engineering -> R.string.catalog_goal_example_engineering
        Subject.Exams -> R.string.catalog_goal_example_exams
        Subject.Geography -> R.string.catalog_goal_example_geography
        Subject.Health -> R.string.catalog_goal_example_health
        Subject.History -> R.string.catalog_goal_example_history
        Subject.Languages, Subject.General -> R.string.catalog_goal_example_languages
        Subject.Law -> R.string.catalog_goal_example_law
        Subject.Math -> R.string.catalog_goal_example_math
        Subject.Science -> R.string.catalog_goal_example_science
        Subject.Society -> R.string.catalog_goal_example_society
        Subject.Tech -> R.string.catalog_goal_example_tech
    }

/** Main pins the chips under the bar on phones, so another category is in reach however far the list scrolls. */
@Composable
private fun CategoryChips(
    categories: List<CategoryLink>,
    onSelect: (String?) -> Unit,
) {
    Surface {
        FilterChips(
            categories.asTabs(),
            stringResource(R.string.catalog_categories),
            onSelect,
            Modifier.padding(horizontal = pageListMargin(), vertical = 8.dp),
        )
    }
}

@Composable
private fun CourseGrid(
    app: AppContainer,
    catalog: CatalogStore,
    navigator: AppNavigator,
    list: CourseList,
    state: LoadState<CoursePage>,
    gridState: LazyGridState,
    header: @Composable () -> Unit,
    chips: (@Composable () -> Unit)?,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val page = state.value
    val scope = rememberCoroutineScope()
    var isLoadingMore by remember(list) { mutableStateOf(false) }
    var loadMoreFailed by rememberSaveable(list) { mutableStateOf(false) }

    val loadMore = {
        if (!isLoadingMore) {
            isLoadingMore = true
            loadMoreFailed = false
            scope.launch {
                loadMoreFailed = !catalog.loadMore(list)
                isLoadingMore = false
            }
        }
    }

    // Main's list loads the next page as its end scrolls into view.
    LaunchedEffect(gridState, list, page?.nextCursor) {
        snapshotFlow {
            gridState.layoutInfo.visibleItemsInfo
                .lastOrNull()
                ?.index ?: 0
        }.distinctUntilChanged()
            .filter { last -> page?.nextCursor != null && last >= gridState.layoutInfo.totalItemsCount - LOAD_AHEAD }
            .collect { if (!loadMoreFailed) loadMore() }
    }

    LazyVerticalGrid(
        columns = GridCells.Adaptive(minSize = 320.dp),
        state = gridState,
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp),
    ) {
        item(key = "header", span = { GridItemSpan(maxLineSpan) }, contentType = "header") { header() }
        // Empty where the categories show apart: the grid's saved place is an index, and a Pixel Fold unfolding
        // recreates its window from chips over the courses to the categories beside them.
        stickyHeader(key = "chips", contentType = "chips") { chips?.invoke() }

        when (state) {
            LoadState.Idle, LoadState.Loading -> {
                item(key = "loading", span = { GridItemSpan(maxLineSpan) }) {
                    Box(Modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                }
            }

            is LoadState.Failed -> {
                item(key = "failed", span = { GridItemSpan(maxLineSpan) }) { LoadFailedMessage(onRetry = onRetry) }
            }

            LoadState.Empty -> {
                item(key = "empty", span = { GridItemSpan(maxLineSpan) }) {
                    EmptyState(
                        icon = R.drawable.ic_pencil_line,
                        title = stringResource(R.string.catalog_empty_title),
                        description = stringResource(R.string.catalog_empty_description),
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }

            is LoadState.Loaded -> {
                item(key = "courses-top", span = { GridItemSpan(maxLineSpan) }) { HorizontalDivider(Modifier.padding(top = 8.dp)) }

                items(state.value.courses, key = { it.id.toString() }, contentType = { "course" }) { course ->
                    CourseCell(app, course, list.category) { navigator.open(AppRoute.CatalogCourse(course.id.toString())) }
                }

                if (state.value.nextCursor != null) {
                    item(key = "more", span = { GridItemSpan(maxLineSpan) }) {
                        LoadMoreFooter(
                            isLoading = isLoadingMore,
                            failed = loadMoreFailed,
                            loadingLabel = stringResource(R.string.catalog_loading_more),
                            failedText = stringResource(R.string.catalog_load_more_failed),
                            onRetry = loadMore,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CourseCell(
    app: AppContainer,
    course: CourseResult,
    category: String?,
    onClick: () -> Unit,
) {
    val locale = currentLocale()
    val subject = Subject.of(course.subject?.value)
    val promise = course.promise?.let { firstSentence(it, course.language) }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = pageMargin(), vertical = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            CourseMark(app, course.imageUrl, course.languageFlag, course.targetLanguage)

            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        course.title,
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    if (subject.key != category) SubjectLabel(subject)
                }

                if (!promise.isNullOrEmpty()) {
                    Spacer(Modifier.size(4.dp))
                    Text(
                        promise,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                // When another course for everyone shares its title, that one says so too, so neither reads as a copy.
                val forProfessionals = course.audience?.value == PRACTITIONER
                val marked = forProfessionals || course.audienceTwin
                if (course.lessonCount > 0 || marked) {
                    Spacer(Modifier.size(6.dp))
                    CourseMeta(course, marked, locale)
                }
            }
        }
        HorizontalDivider()
    }
}

/** Main's `getFirstSentence`, by the course's own language. */
internal fun firstSentence(
    text: String,
    language: String,
): String {
    val trimmed = text.trim()
    val sentences = BreakIterator.getSentenceInstance(Locale.forLanguageTag(language)).apply { setText(trimmed) }
    val end = sentences.next().takeIf { it != BreakIterator.DONE } ?: trimmed.length
    return trimmed.substring(0, end).trim()
}

private const val LOAD_AHEAD = 4

@Composable
private fun CourseMeta(
    course: CourseResult,
    marked: Boolean,
    locale: Locale,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        if (marked) {
            AudienceMark(course.audience?.value == PRACTITIONER, MaterialTheme.typography.bodySmall)
        }
        if (marked && course.lessonCount > 0) {
            Text(
                FACT_SEPARATOR.trim(),
                color = muted,
                style = MaterialTheme.zoonkType.data,
                modifier = Modifier.clearAndSetSemantics {},
            )
        }
        if (course.lessonCount > 0) {
            Text(
                pluralStringResource(
                    R.plurals.catalog_course_meta,
                    course.lessonCount.toInt(),
                    course.lessonCount.toInt(),
                    formatTotalDuration(course.estimatedMinutes, locale),
                ),
                color = muted,
                style = MaterialTheme.zoonkType.data,
            )
        }
    }
}
