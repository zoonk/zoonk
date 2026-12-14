package com.zoonk.android.feature.onboarding.course

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.CatalogNotFound
import com.zoonk.android.feature.catalog.CatalogStore
import com.zoonk.android.feature.catalog.CourseDetail
import com.zoonk.android.feature.catalog.goalOnCourse
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.goalLimitGateWords
import com.zoonk.android.feature.onboarding.goalStartLimit
import com.zoonk.android.feature.onboarding.lifted
import com.zoonk.android.feature.onboarding.setup.LevelChoiceList
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.onboarding.setup.StepHeading
import com.zoonk.android.feature.onboarding.start.CreateAccountButton
import com.zoonk.android.feature.onboarding.start.GoalFooter
import com.zoonk.android.feature.onboarding.start.GoalLimitButtons
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CourseChapter
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.launch

@Composable
fun CourseStartScreen(
    route: AppRoute.CourseStart,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val summary by app.learnerSummary.summary.collectShown()
    val retryScope = rememberCoroutineScope()
    if (session is SessionState.SignedIn && summary.value == null) {
        when (summary) {
            is LoadState.Failed -> LoadFailedMessage(onRetry = { retryScope.launch { app.learnerSummary.summary.refresh() } })
            LoadState.Loading, LoadState.Idle -> PageLoading()
            else -> Unit
        }
        if (summary !is LoadState.Empty) return
    }
    CourseStartScreen(
        route = route,
        catalog = app.catalog,
        store = app.onboarding,
        allowance = app.subscriptions.allowance,
        signedIn = session is SessionState.SignedIn,
        existingGoalId =
            summary.value
                ?.goalOnCourse(route.courseId)
                ?.id
                ?.toString(),
        navigator = navigator,
        hasCurrentGoal =
            summary.value?.goals.orEmpty().any {
                it.isActive && it.kind != LearnerSummaryGoal.Kind.EXPLAIN &&
                    it.status == LearnerSummaryGoal.Status.ACTIVE
            },
        existingGoalActive = summary.value?.goalOnCourse(route.courseId)?.isActive != false,
    )
}

/** Opening it creates nothing: only submitting starts the course, and a course a goal already follows opens that goal. */
@Composable
internal fun CourseStartScreen(
    route: AppRoute.CourseStart,
    catalog: CatalogStore,
    store: OnboardingStore,
    allowance: Resource<AllowanceResponse>,
    signedIn: Boolean,
    existingGoalId: String?,
    navigator: AppNavigator,
    existingGoalActive: Boolean = true,
    hasCurrentGoal: Boolean = false,
) {
    val vm = viewModel { CourseStartViewModel(store, createSavedStateHandle()) }
    VisitOf(vm.visit)
    val language = currentLocale().language
    val opened = catalog.course[route.courseId]
    val openedState by opened.collectShown()
    val startLanguage = openedState.value?.course?.startLanguage(language) ?: CourseStartLanguage.Same
    // The learner never sees the other language's version: its start loads the one in theirs.
    val resource = (startLanguage as? CourseStartLanguage.Edition)?.let { catalog.course[it.edition.id.toString()] } ?: opened
    val state by resource.collectShown()
    val caps by allowance.collectShown()
    val scope = rememberCoroutineScope()
    val openGoal = { goalId: String, inSetup: Boolean ->
        navigator.closeSection()
        if (inSetup) navigator.open(AppRoute.GoalSetup(goalId)) else navigator.showRoot(AppTab.Today)
    }
    val started = vm.started
    // A start that just made the goal leads there itself, though the summary may name it first.
    if (started != null) {
        LaunchedEffect(started) { openGoal(started.goalId, started.inSetup) }
    } else if (existingGoalId != null && !vm.isStarting) {
        LaunchedEffect(existingGoalId) { openGoal(existingGoalId, !existingGoalActive || store.inSetup(existingGoalId)) }
    }

    PageScaffold(
        onBack = navigator::back,
        actions = {
            if (!signedIn) TextButton(onClick = { navigator.open(AppRoute.Login) }) { Text(stringResource(R.string.gate_log_in)) }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
            when (val shown = state) {
                is LoadState.Loaded -> {
                    if (existingGoalId == null) {
                        BeforeFold { beforeFold ->
                            Box(beforeFold.fillMaxSize()) {
                                CourseStartForm(
                                    shown.value,
                                    route.takeIf { startLanguage == CourseStartLanguage.Same }?.chapterId,
                                    (startLanguage as? CourseStartLanguage.LearnerLanguage)?.let {
                                        languageNote(shown.value.course.language, it.language)
                                    },
                                    vm,
                                    caps.value?.goalStartLimit(),
                                    hasCurrentGoal,
                                    signedIn,
                                    navigator,
                                )
                            }
                        }
                    } else {
                        PageLoading()
                    }
                }

                is LoadState.Failed -> {
                    if (shown.error == ApiError.NotFound) {
                        CatalogNotFound(navigator)
                    } else {
                        LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                    }
                }

                LoadState.Empty -> {
                    CatalogNotFound(navigator)
                }

                LoadState.Idle, LoadState.Loading -> {
                    PageLoading()
                }
            }
        }
    }
}

@Composable
private fun CourseStartForm(
    detail: CourseDetail,
    chapterId: String?,
    languageNote: String?,
    vm: CourseStartViewModel,
    upFront: GoalLimitReason?,
    hasCurrentGoal: Boolean,
    signedIn: Boolean,
    navigator: AppNavigator,
) {
    val course = detail.course
    val chapter = detail.chapters.find { it.id.toString() == chapterId && it.lessonCount > 0 }
    val planned = chapter?.let { detail.chapters.drop(detail.chapters.indexOf(it)) } ?: detail.chapters
    // A cap whose day came while the page is open gives the choices and Continue back; the server decides again.
    val limit =
        ((vm.failure as? CourseStartFailure.Limit)?.reason ?: upFront.takeIf { vm.failure == null })
            ?.takeUnless { GoalError.Limit(it).lifted() }
    val blocked = limit != null && (limit.needsAccount || limit.isPlusLimit)
    val language = currentLocale().language
    val start = { vm.start(course.id.toString(), chapter?.id?.toString(), language) }
    val remedy = { to: AppRoute -> navigator.open(to) }

    SetupColumn {
        CourseStartHeading(course.title, chapter?.title, languageNote, gate = limit?.takeIf { blocked })

        if (!blocked) {
            if (chapter != null) {
                PlanPreview(planned)
            } else {
                LevelChoiceList(vm.level, course.quickTestMinutes.toInt(), onChange = vm::pick, readOnly = vm.isStarting)
            }
            if (hasCurrentGoal) {
                CourseStartNote()
            }
        }

        // The heading says why; the bar holds only the way on (main's `CourseStartBlockedAction`).
        if (blocked) {
            OnboardingActions {
                if (limit.needsAccount) {
                    CreateAccountButton { remedy(AppRoute.Login) }
                } else {
                    GoalLimitButtons(limit, onSubscribe = { remedy(AppRoute.Subscription) }, onOpenPlan = { remedy(AppRoute.Plan()) })
                }
            }
            return@SetupColumn
        }

        GoalFooter(
            error = limit?.let(GoalError::Limit),
            onCreateAccount = { remedy(AppRoute.Login) },
            onOpenPlan = { remedy(AppRoute.Plan()) },
            onSubscribe = { remedy(AppRoute.Subscription) },
        ) {
            if (vm.failure == CourseStartFailure.Failed) {
                Text(
                    stringResource(R.string.onboarding_course_failed),
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (!blocked) {
                val starting = stringResource(R.string.onboarding_course_starting)
                Button(
                    busy = vm.isStarting,
                    onClick = start,
                    modifier =
                        Modifier.fillMaxWidth().semantics {
                            liveRegion = LiveRegionMode.Polite
                            if (vm.isStarting) stateDescription = starting
                        },
                    enabled = chapter != null || vm.level != null,
                ) {
                    Text(stringResource(if (hasCurrentGoal) R.string.search_start_new_goal else R.string.onboarding_continue))
                }
                if (!signedIn && vm.failure == null) {
                    Text(
                        stringResource(R.string.onboarding_course_start_free),
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
    }
}

@Composable
private fun CourseStartHeading(
    course: String,
    chapter: String?,
    languageNote: String?,
    gate: GoalLimitReason?,
) {
    when {
        // A start that stops says why in its heading, with the course as its subject (main's `StartHeading`).
        gate != null -> {
            val words = goalLimitGateWords(gate)
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                StepHeading(words.title ?: course, words.line, subject = chapter ?: course)
            }
        }

        else -> {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StepHeading(chapter ?: stringResource(R.string.onboarding_level_title), subject = course)
                val note = if (chapter != null) stringResource(R.string.onboarding_course_chapter_description) else languageNote
                if (note != null) {
                    val icon = if (chapter != null) R.drawable.ic_bookmark else R.drawable.ic_translate
                    val muted = MaterialTheme.colorScheme.onSurfaceVariant
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(18.dp), tint = muted)
                        Text(note, color = muted, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

/** Main's: a course with no version in the app's language says the lessons will be in it. */
@Composable
private fun languageNote(
    courseLanguage: String,
    language: String,
): String {
    val locale = currentLocale()
    return stringResource(R.string.onboarding_course_language_note, languageName(courseLanguage, locale), languageName(language, locale))
}

/** The chapters a chapter's start plans, the first few by name. */
@Composable
private fun PlanPreview(chapters: List<CourseChapter>) {
    val lessons = chapters.sumOf { it.lessonCount }.toInt()
    val more = chapters.size - PREVIEW_CHAPTERS
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    Column {
        Text(
            pluralStringResource(R.plurals.onboarding_course_chapters, chapters.size, chapters.size) + FACT_SEPARATOR +
                pluralStringResource(R.plurals.onboarding_course_lessons, lessons, lessons),
            modifier = Modifier.semantics { heading() },
            color = muted,
            style = MaterialTheme.typography.labelMedium.withTabularFigures(),
        )
        chapters.take(PREVIEW_CHAPTERS).forEachIndexed { index, chapter ->
            if (index > 0) HorizontalDivider()
            Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "${index + 1}",
                    modifier = Modifier.width(16.dp).alignByBaseline(),
                    color = muted,
                    style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                )
                Text(
                    chapter.title,
                    modifier = Modifier.alignByBaseline(),
                    fontWeight = FontWeight.Medium,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
        if (more > 0) {
            Text(
                pluralStringResource(R.plurals.onboarding_course_more_chapters, more, more),
                modifier = Modifier.padding(start = 28.dp),
                color = muted,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

private const val PREVIEW_CHAPTERS = 4
