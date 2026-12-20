package com.zoonk.android.feature.explain

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LocalTextStyle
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.player.LessonColumnBeforeFold
import com.zoonk.android.feature.player.LessonEndSlot
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.LessonReadouts
import com.zoonk.android.feature.player.PlayingLesson
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.QUICK_EXPLANATION_MINUTES
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.ShimmerText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.taskBarColumn
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.Explanation
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

private const val OUTLINE_PLACEHOLDERS = 5

/** The first screen usually shows within about 20 seconds. */
private val SLOW = 45.seconds

/** The written explanation can lag the run's end by a moment, so it's read again until it shows. */
private val READ_AGAIN = 2.seconds

/**
 * `/explain/{goalId}` (main's `ExplainClient`): a quick explanation's outline while it's written,
 * then its lesson, which ends with what the learner now knows and where to go further.
 */
@Composable
fun ExplainScreen(
    route: AppRoute.Explain,
    app: AppContainer,
    navigator: AppNavigator,
    declined: @Composable (question: String, onNewGoal: () -> Unit) -> Unit,
) {
    val resource = remember(route.goalId) { app.explain.explanation(route.goalId) }
    val load by resource.collectShown()
    val scope = rememberCoroutineScope()

    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = navigator::closeTask) { padding ->
                PageLoading(Modifier.padding(padding))
            }
        }

        is LoadState.Failed, LoadState.Empty -> {
            TaskScaffold(onClose = navigator::closeTask) { padding ->
                BeforeFold(Modifier.padding(padding)) { beforeFold ->
                    Column(
                        beforeFold.fillMaxSize().padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(stringResource(R.string.explain_load_failed), style = MaterialTheme.typography.titleMedium)
                        LoadFailureRetry(onRetry = { scope.launch { resource.refresh() } })
                    }
                }
            }
        }

        is LoadState.Loaded -> {
            ExplanationView(
                route,
                state.value.explanation,
                state.value.lesson,
                app,
                navigator,
                declined,
                readAgain = { resource.refresh() },
            )
        }
    }
}

@Composable
private fun ExplanationView(
    route: AppRoute.Explain,
    explanation: Explanation,
    playable: PlayableLesson?,
    app: AppContainer,
    navigator: AppNavigator,
    declined: @Composable (question: String, onNewGoal: () -> Unit) -> Unit,
    readAgain: suspend () -> Unit,
) {
    val viewModel =
        viewModel(key = "explain:${route.goalId}") {
            ExplainViewModel(route.goalId, app.explain, app.cache, app.sessions, { LiveGenerationSource(app.api, it) })
        }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    // A learner who waited sees the finished outline first; one opening a written explanation reads it at once.
    val readsAtOnce = rememberSaveable { explanation.lesson != null }
    var started by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(explanation, (session as? SessionState.SignedIn)?.session) { viewModel.show(explanation) }

    if (explanation.status == Explanation.Status.DECLINED) {
        ExplainDeclined(onClose = navigator::closeTask) { declined(explanation.question) { finish(explanation, navigator) } }
    } else if (playable != null && (readsAtOnce || started)) {
        val exits = remember(navigator) { explainExits(navigator) }

        PlayingLesson(
            route = AppRoute.Lesson(playable.id),
            app = app,
            load = LessonLoad.Ready(playable),
            navigator = navigator,
            exits = exits,
            endSlot =
                LessonEndSlot(
                    body = { state -> ExplainEnding(explanation, state, navigator, readAgain) },
                    done = { finish(explanation, navigator) },
                ),
        )
    } else {
        ExplainWaiting(explanation, viewModel, navigator, readAgain, onStart = { started = true })
    }
}

private fun explainExits(navigator: AppNavigator) =
    object : LessonPlayerExits {
        override fun close() = navigator.closeTask()

        override fun open(route: AppRoute) = navigator.open(route)

        override fun replace(route: AppRoute) {
            navigator.closeTask()
            navigator.open(route)
        }
    }

/** Main's: a learner with a plan goes back to Today; one without starts a goal. */
private fun finish(
    explanation: Explanation,
    navigator: AppNavigator,
) {
    navigator.closeTask()
    if (explanation.hasStudyGoal) navigator.showRoot(AppTab.Today) else navigator.open(AppRoute.StartGoal())
}

/** Only fills the words in: reading them waits for the learner's tap there. */
private fun startGoal(
    words: String,
    navigator: AppNavigator,
) {
    navigator.closeTask()
    navigator.open(AppRoute.StartGoal(goal = words))
}

/** A question too harmful to explain, said in Start's words, with a way to a new goal. */
@Composable
private fun ExplainDeclined(
    onClose: () -> Unit,
    page: @Composable () -> Unit,
) {
    TaskScaffold(onClose = onClose, lonePage = true) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) { page() }
    }
}

@Composable
internal fun ExplainWaiting(
    explanation: Explanation,
    viewModel: ExplainViewModel,
    navigator: AppNavigator,
    readAgain: suspend () -> Unit,
    onStart: () -> Unit,
) {
    val run by viewModel.run.collectAsStateWithLifecycle()
    val ready = explanation.lesson != null
    val failed = run.status == GenerationRun.Status.Failed

    // A run that stopped may have declined the question, which the explanation says once read again.
    LaunchedEffect(failed) { if (failed) readAgain() }

    LaunchedEffect(run.status == GenerationRun.Status.Ready && !ready) {
        if (run.status == GenerationRun.Status.Ready && !ready) {
            while (true) {
                readAgain()
                delay(READ_AGAIN)
            }
        }
    }
    com.zoonk.android.data
        .TrackVisibleWait("explanation", "explanation", explanation.goalId.toString())

    TaskScaffold(
        onClose = navigator::closeTask,
        lonePage = true,
        bottomBar =
            if (ready) {
                {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Button(onClick = onStart, modifier = Modifier.taskBarColumn()) { Text(stringResource(R.string.explain_see)) }
                    }
                }
            } else {
                null
            },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberBarScrollState())) {
            LessonColumnBeforeFold {
                ExplainHeading(explanation.title)
                if (!ready) GenerationWait(GenerationKind.Explanation, run, onRetry = viewModel::retry)
                Outline(explanation.outline)
                DeeperRow(explanation, navigator)
                if (!ready && !failed) SlowWait(explanation, viewModel)
            }
        }
    }
}

@Composable
private fun quickExplanationLabel() = stringResource(R.string.explain_quick, formatMinutes(QUICK_EXPLANATION_MINUTES, currentLocale()))

@Composable
private fun ExplainHeading(
    title: String,
    subtitle: String? = null,
    eyebrow: @Composable () -> Unit = {
        Eyebrow(quickExplanationLabel())
    },
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        eyebrow()
        Text(title, modifier = Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
        subtitle?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
    }
}

/** Main's `Outline`: the screens to come, numbered, with placeholders until the run names them. */
@Composable
private fun Outline(titles: List<String>) {
    val locale = currentLocale()

    Column {
        val rows = titles.ifEmpty { List(OUTLINE_PLACEHOLDERS) { null } }
        rows.forEachIndexed { index, title ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    formatNumber((index + 1).toDouble(), locale),
                    color = MaterialTheme.zoonk.faint,
                    style = MaterialTheme.zoonkType.data,
                )
                if (title == null) {
                    Box(
                        Modifier
                            .height(14.dp)
                            .width((80 + index * 24).dp)
                            .background(MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.shapes.small),
                    )
                } else {
                    Text(title, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        HorizontalDivider()
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            MarkIcon(R.drawable.ic_help)
            Text(
                stringResource(R.string.explain_one_question),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/** Main's `DeeperStart`: the course it belongs to, or a goal for the whole subject. */
@Composable
private fun DeeperRow(
    explanation: Explanation,
    navigator: AppNavigator,
) {
    val course = explanation.goFurther.course
    val goal = stringResource(R.string.explain_deeper_goal, topicOf(explanation.title))

    GoFurtherRow(
        icon = R.drawable.ic_school,
        title = stringResource(R.string.explain_deeper),
        description =
            if (course !=
                null
            ) {
                stringResource(R.string.explain_deeper_course, course.title)
            } else {
                stringResource(R.string.explain_deeper_subject)
            },
    ) {
        if (course != null) {
            navigator.closeTask()
            navigator.open(AppRoute.CourseStart(course.id.toString()))
        } else {
            startGoal(goal, navigator)
        }
    }
}

/** Main's `toTopic`: the title as a topic mid-sentence, keeping an acronym's capitals. */
internal fun topicOf(title: String): String {
    val topic = title.trim().trimEnd('?', '!', '.')
    val acronym = topic.take(2).let { it.length == 2 && it.all(Char::isUpperCase) }
    return if (acronym) topic else topic.replaceFirstChar { it.lowercase() }
}

@Composable
private fun GoFurtherRow(
    icon: Int,
    title: String,
    description: String,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = { MarkIcon(icon) },
        supporting = listRowDescription(description),
    )
}

/** Main's `SlowWait`: after a while, a way to ask again; once asked, it says the explanation is still coming. */
@Composable
internal fun SlowWait(
    explanation: Explanation,
    viewModel: ExplainViewModel,
) {
    var slow by remember { mutableStateOf(false) }
    val retry = viewModel.slowRetry

    LaunchedEffect(Unit) {
        delay(SLOW)
        slow = true
    }

    if (!slow) return

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            stringResource(if (retry == ExplainViewModel.SlowRetry.Idle) R.string.explain_slow else R.string.explain_still_writing),
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        if (retry != ExplainViewModel.SlowRetry.Asked) {
            OutlinedButton(
                busy = retry == ExplainViewModel.SlowRetry.Asking,
                onClick = { viewModel.retrySlow(explanation) },
                leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
            ) { Text(stringResource(R.string.explain_try_again)) }
        }
    }
}

/** Main's ending spaces its sections 28px apart, 8 more than the result's own spacing. */
private val SECTION_GAP = 8.dp

/** Main's `ExplainEnding`: what the learner now knows, the explanation in a few sentences, and where to go further. */
@Composable
internal fun ExplainEnding(
    explanation: Explanation,
    state: LessonPlayerState,
    navigator: AppNavigator,
    readAgain: suspend () -> Unit,
) {
    val saving = state.completion?.status == CompletionStatus.Saving
    val locale = currentLocale()

    // The course to go further is linked a few seconds after the explanation can be read.
    LaunchedEffect(Unit) { if (explanation.goFurther.course == null) readAgain() }

    ResultPages(
        withMoment = false,
        columnModifier = Modifier.taskColumn(),
        done = {
            ExplainHeading(stringResource(R.string.explain_now_you_know), subtitle = explanation.title, eyebrow = {})

            if (saving) {
                ShimmerText(
                    stringResource(R.string.player_saving_progress),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = LocalTextStyle.current,
                )
            } else {
                LessonReadouts(state)
            }

            if (!saving && explanation.recap.isNotEmpty()) {
                Column(Modifier.padding(top = SECTION_GAP), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    SectionHeader(
                        pluralStringResource(
                            R.plurals.explain_recap,
                            explanation.recap.size,
                            formatNumber(explanation.recap.size.toDouble(), locale),
                        ),
                    )
                    Column {
                        explanation.recap.forEachIndexed { index, sentence ->
                            if (index > 0) HorizontalDivider()
                            Row(Modifier.padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text(
                                    formatNumber((index + 1).toDouble(), locale),
                                    color = MaterialTheme.zoonk.faint,
                                    style = MaterialTheme.zoonkType.data,
                                )
                                Text(sentence, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
            }
        },
        next = {
            if (!saving) {
                Column(Modifier.padding(top = SECTION_GAP), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    SectionHeader(stringResource(R.string.explain_go_further))
                    DeeperRow(explanation, navigator)
                    explanation.goFurther.questions.forEach { question ->
                        GoFurtherRow(R.drawable.ic_help, question, quickExplanationLabel()) { startGoal(question, navigator) }
                    }
                }
            }
        },
    )
}
