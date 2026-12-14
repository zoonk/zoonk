package com.zoonk.android.feature.pattern

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.practice.RunFinished
import com.zoonk.android.feature.practice.RunFrame
import com.zoonk.android.feature.practice.RunIntro
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.RunMeter
import com.zoonk.android.feature.practice.RunPage
import com.zoonk.android.feature.practice.RunVerdict
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.runAccount
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.ChoiceCheck
import com.zoonk.android.feature.questions.ChoiceQuestion
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.Verdict
import com.zoonk.android.feature.questions.verdict
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.storyMissions
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MistakePattern
import com.zoonk.api.models.MistakePatternContrastInner
import com.zoonk.api.models.MistakePatternDrillInner
import com.zoonk.api.models.MistakePatternPracticeResult
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun PatternScreen(
    route: AppRoute.Pattern,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val patternId = remember(route.patternId) { runCatching { UUID.fromString(route.patternId) }.getOrNull() }
    if (patternId == null) {
        TaskNotFound(navigator)
        return
    }
    val viewModel =
        viewModel(key = "pattern:$patternId:${route.sessionId}:${runAccount(app)}") {
            PatternViewModel(
                patternId,
                app.patterns,
                createSavedStateHandle(),
                leadsOn = route.sessionId != null,
                submission = app.sessions.current?.let { app.drafts.open(it, "pattern.unsent.$patternId", PatternSubmission.serializer()) },
            )
        }
    val state by viewModel.state.collectAsStateWithLifecycle()
    val closed by viewModel.closed.collectAsStateWithLifecycle()

    LaunchedEffect(closed) { if (closed) navigator.closeTask() }
    BackHandler(onBack = viewModel::leave)

    val skip =
        route.blockId?.toUuidOrNull()?.let { blockId -> studyBlockSkip(app, navigator) { it.blockId == blockId } }
    CompositionLocalProvider(LocalStudyBlockSkip provides (skip ?: StudyBlockSkipAction())) {
        when (val drill = state) {
            null -> PatternRead(viewModel, navigator, onClose = viewModel::leave)
            else -> PatternContent(drill, viewModel, app, navigator::open) { navigator.leaveTaskFor(AppRoute.Session()) }
        }
    }
}

/** Until the pattern is read; then the drill keeps it while its save refreshes the read. */
@Composable
private fun PatternRead(
    viewModel: PatternViewModel,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    val loaded by viewModel.pattern.collectShown()
    val scope = rememberCoroutineScope()

    when (val read = loaded) {
        is LoadState.Loaded -> {
            LaunchedEffect(read.value) { viewModel.begin(read.value) }
            RunLoading(onClose)
        }

        is LoadState.Failed -> {
            if (read.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                RunLoadFailed(onClose, onRetry = { scope.launch { viewModel.pattern.refresh() } })
            }
        }

        else -> {
            RunLoading(onClose)
        }
    }
}

@Composable
internal fun PatternContent(
    drill: PatternDrill,
    viewModel: PatternViewModel,
    app: AppContainer,
    navigate: (AppRoute) -> Unit = {},
    onNext: () -> Unit = {},
) {
    val step = drill.step
    val onClose = viewModel::leave
    when {
        drill.isTypos -> {
            TyposPattern(drill.pattern, onClose)
        }

        step is DrillStep.Result -> {
            PatternResult(
                drill.pattern.title,
                drill.pattern.id.toString(),
                step.result,
                onNext = onNext.takeIf { viewModel.leadsOn },
                onClose,
                navigate,
            )
        }

        step is DrillStep.Question -> {
            PatternQuestion(drill, step.index, viewModel, app, onClose)
        }

        else -> {
            PatternIntroPage(drill.pattern, onStart = viewModel::start, onClose = onClose)
        }
    }
}

@Composable
private fun TyposPattern(
    pattern: MistakePattern,
    onClose: () -> Unit,
) {
    RunPage(
        onClose = onClose,
        title = { LessonTitle(stringResource(R.string.pattern_title)) },
        headerActions = { TaskBlockMenu(LocalStudyBlockSkip.current) },
        bottomBar = {
            TaskActionBar {
                TaskActions { width -> Button(onClick = onClose, modifier = width) { Text(stringResource(R.string.pattern_done)) } }
            }
        },
    ) {
        RunIntro(title = stringResource(R.string.pattern_just_typos), detail = stringResource(R.string.pattern_typos_detail))
        if (pattern.rule.isNotBlank()) ReadingText(pattern.rule, style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun PatternIntroPage(
    pattern: MistakePattern,
    onStart: () -> Unit,
    onClose: () -> Unit,
) {
    RunPage(
        onClose = onClose,
        title = { LessonTitle(stringResource(R.string.pattern_title)) },
        headerActions = { TaskBlockMenu(LocalStudyBlockSkip.current) },
        bottomBar = {
            TaskActionBar {
                TaskActions { width ->
                    Button(onClick = onStart, modifier = width) { Text(stringResource(R.string.pattern_practice)) }
                }
            }
        },
    ) {
        PatternHeader(pattern)
        PatternCases(pattern.examples)
        ReadingText(pattern.rule, style = MaterialTheme.zoonkType.lessonText)
        ContrastRows(pattern.contrast)
    }
}

/** The pattern's title, with how often it came up in a badge beside it once it came up more than once. */
@Composable
private fun PatternHeader(pattern: MistakePattern) {
    val count = pattern.occurrences.toInt()

    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.Top) {
        Text(pattern.title, Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.displaySmall)
        if (count > 1) {
            val spoken = pluralStringResource(R.plurals.pattern_seen_times, count, count)
            Text(
                stringResource(R.string.pattern_times, formatNumber(count.toDouble(), currentLocale())),
                Modifier
                    .padding(top = 8.dp)
                    .clip(RoundedCornerShape(ZoonkRadius.md))
                    .background(MaterialTheme.zoonk.destructive.copy(alpha = 0.12f))
                    .padding(horizontal = 8.dp, vertical = 4.dp)
                    .clearAndSetSemantics { contentDescription = spoken },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.zoonkType.data.copy(fontWeight = FontWeight.Medium),
            )
        }
    }
}

@Composable
private fun PatternQuestion(
    drill: PatternDrill,
    index: Int,
    viewModel: PatternViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) {
    val saveReport = rememberSaveFailureReport(app, "pattern")
    val pattern = drill.pattern
    val question = pattern.drill[index]
    val checked = drill.answer
    var ruleOpen by rememberSaveable { mutableStateOf(false) }
    var seen by rememberSaveable { mutableStateOf<Int?>(null) }
    val arrives = remember(index) { seen != index }
    if (checked != null) SideEffect { seen = index }
    val right = checked?.trim() == question.answer.trim()

    RunFrame(
        title = pattern.title,
        question = null,
        place = index,
        app = app,
        onClose = onClose,
        mainAction =
            when {
                checked != null -> viewModel::next
                drill.picked != null -> viewModel::check
                else -> null
            },
        report = null,
        // Main's pattern drill counts a checked answer as done before Continue; a study block doesn't.
        progress = { RunMeter(index, pattern.drill.size, drill.segments, done = if (checked == null) index else index + 1) },
        actions = { ruleShown ->
            val failed = drill.failures > 0 && !drill.saving
            if (failed) SaveErrorText(drill.failures, viewModel::retry, onReport = saveReport::open)
            TaskActions { width ->
                if (!ruleShown) {
                    OutlinedButton(onClick = { ruleOpen = true }) {
                        Icon(
                            painterResource(R.drawable.ic_menu_book),
                            contentDescription = null,
                            modifier = Modifier.padding(end = 8.dp).size(18.dp),
                        )
                        Text(stringResource(R.string.pattern_see_rule))
                    }
                }
                val label =
                    when {
                        checked == null -> R.string.practice_check
                        index + 1 == pattern.drill.size -> R.string.pattern_see_how_it_went
                        else -> R.string.practice_continue
                    }
                Button(
                    busy = drill.saving,
                    onClick = { if (checked == null) viewModel.check() else viewModel.next() },
                    enabled = checked != null || drill.picked != null,
                    modifier = if (checked != null && !failed) width.focusOnShow() else width,
                ) { Text(stringResource(label)) }
            }
        },
        aside = { RuleDetails(pattern) },
        asideTitle = stringResource(R.string.pattern_rule),
        verdict =
            checked?.let {
                val verdict = verdict(right)
                RunVerdict(verdict.tone, arrives, right) { PatternVerdict(verdict, right, question) }
            },
    ) { part, _, ruleShown ->
        key(index) {
            if (part.showsScreen) QuestionTitle(question.sentence, graded = checked != null, translation = question.translation)
            if (part.showsTurn) PatternChoices(question, checked, viewModel)
        }
        if (ruleOpen && !ruleShown) RuleSheet(pattern) { ruleOpen = false }
    }
}

@Composable
private fun PatternChoices(
    question: MistakePatternDrillInner,
    checked: String?,
    viewModel: PatternViewModel,
) {
    ChoiceQuestion(
        options = question.options,
        modifier = Modifier.focusOnShow(),
        select = null,
        check =
            checked?.let {
                ChoiceCheck(
                    correct =
                        listOfNotNull(
                            question.options.indexOfFirst { option -> option.trim() == question.answer.trim() }.takeIf {
                                it >=
                                    0
                            },
                        ),
                    picked = listOf(question.options.indexOf(it)),
                )
            },
        enabled = checked == null,
        onAnswer = { viewModel.pick((it as? Answer.Choice)?.index) },
    )
}

/** A drill's verdict in its bar: the right option on a miss, and its one short explanation whole, so it needs no Explain. */
@Composable
private fun PatternVerdict(
    verdict: Verdict,
    right: Boolean,
    question: MistakePatternDrillInner,
) {
    VerdictBar(verdict.tone) {
        VerdictHeader(verdict.label)
        if (!right) VerdictAnswer(question.answer)
        question.feedback.takeIf { it.isNotBlank() }?.let { VerdictReason(it) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RuleSheet(
    pattern: MistakePattern,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(start = 24.dp, end = 24.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(pattern.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            RuleDetails(pattern)
        }
    }
}

@Composable
private fun RuleDetails(pattern: MistakePattern) {
    ContrastRows(pattern.contrast)
    ReadingText(pattern.rule, style = MaterialTheme.typography.bodyMedium)
    PatternCases(pattern.examples)
}

@Composable
private fun ContrastRows(contrast: List<MistakePatternContrastInner>) {
    if (contrast.isEmpty()) return
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    Column {
        contrast.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            FlowRow(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ReadingText(
                    contrastLabel(row.label, quiet),
                    Modifier.padding(end = 12.dp).alignByBaseline(),
                    style = MaterialTheme.typography.bodyMedium,
                )
                ReadingText(
                    row.example,
                    Modifier.alignByBaseline(),
                    color = quiet,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

private fun contrastLabel(
    label: String,
    quiet: Color,
) = buildAnnotatedString {
    val parts = label.split(" + ")
    withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(parts.first()) }
    if (parts.size > 1) withStyle(SpanStyle(color = quiet)) { append(" + " + parts.drop(1).joinToString(" + ")) }
}

@Composable
private fun PatternResult(
    title: String,
    patternId: String,
    result: MistakePatternPracticeResult,
    onNext: (() -> Unit)?,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit,
) {
    val beats =
        remember(result) {
            earnedBeats(
                Earned(
                    id = patternId,
                    ceremony = result.ceremony,
                    certificates = result.certificates,
                    level = result.reached.level,
                    energy = result.reached.energy,
                    missions = result.missionMoment?.storyMissions(patternId),
                ),
            )
        }
    val wayOn = onNext ?: onClose
    val wayOnLabel = if (onNext != null) R.string.player_action_continue else R.string.pattern_done

    Story(
        beats = beats,
        live = true,
        onClose = onClose,
        navigate = navigate,
        openingSound = SoundCue.Done,
        opening = { page ->
            RunFinished(
                title = stringResource(R.string.practice_done_title),
                action = stringResource(if (page.next != null) R.string.player_action_continue else wayOnLabel),
                saving = page.doneBusy,
                note = page.doneNote,
                onClose = onClose,
                headerTitle = title,
                onAction = { page.next?.invoke(1) ?: wayOn() },
                detail = stringResource(R.string.pattern_got_it).takeIf { result.correct == result.total },
            ) {
                MomentReadouts(brainPower = result.brainPower, score = MomentScore(result.total.toInt(), result.correct.toInt()))
            }
        },
        onDone = wayOn,
        lastActions = { main -> Button(onClick = wayOn, modifier = main) { Text(stringResource(wayOnLabel)) } },
    )
}
