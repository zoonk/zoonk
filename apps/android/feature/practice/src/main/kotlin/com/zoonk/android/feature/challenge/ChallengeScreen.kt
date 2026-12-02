package com.zoonk.android.feature.challenge

import android.text.format.DateFormat
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.checkpoint.checkpointName
import com.zoonk.android.feature.conversation.ChecklistRow
import com.zoonk.android.feature.mock.MockPreparingNote
import com.zoonk.android.feature.mock.MockScheduleSheet
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.feature.plan.lessonsText
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.writing.ChooseOnToday
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.Challenge
import com.zoonk.api.models.MockLeftOut
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import java.util.UUID

/** `/challenge/{planItemId}`: a challenge before and on its day, and its move to Monday. */
@Composable
fun ChallengeScreen(
    route: AppRoute.Challenge,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val planItemId = remember(route.planItemId) { runCatching { UUID.fromString(route.planItemId) }.getOrNull() }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.session
    if (planItemId == null) {
        TaskNotFound(navigator)
        return
    }
    if (signedIn == null) {
        RunLoading(navigator::closeTask)
        return
    }
    val viewModel =
        viewModel(key = "challenge:$planItemId:${signedIn.localId}") {
            ChallengeViewModel(
                planItemId,
                route.sessionId,
                app.challenges,
                LiveGenerationSource(app.api, signedIn),
                createSavedStateHandle(),
                app.mocks,
            )
        }
    var scheduling by rememberSaveable { mutableStateOf(false) }
    if (scheduling) {
        MockScheduleSheet(app.mockSchedule, planItemId, navigator) { scheduling = false }
    }
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    if (ui.moved != null) {
        ChallengeMoved(ui, viewModel, navigator)
        return
    }
    val loaded by app.challenges.challenges[ui.planItemId].collectShown()
    val scope = rememberCoroutineScope()

    // A started block replaces the intro, so Back from it returns to where the challenge was opened.
    LaunchedEffect(ui.opening) {
        ui.opening?.let {
            viewModel.opened()
            navigator.closeTask()
            navigator.open(it)
        }
    }

    when (val read = loaded) {
        is LoadState.Loaded -> {
            val challenge = read.value
            val blockId = challenge.blockId
            // A language call opens on its own screen until it's won or locked.
            if (challenge.call != null && blockId != null && challenge.status != Challenge.Status.DONE && !challenge.locked) {
                LaunchedEffect(blockId) {
                    navigator.closeTask()
                    navigator.open(AppRoute.Checkpoint(blockId.toString(), route.sessionId))
                }
                RunLoading(navigator::closeTask)
                return
            }
            val skipId = route.blockId?.toUuidOrNull() ?: blockId
            val skip =
                skipId?.takeUnless { challenge.mock }?.let { id ->
                    studyBlockSkip(app, navigator, route.sessionId?.toUuidOrNull(), select = { it.id == id })
                }
            val view = LocalView.current
            val profile by app.learningProfile.profile.collectShown()
            val soundsOn = (profile as? LoadState.Loaded)?.value?.soundsEnabled ?: true
            ChallengeView(
                challenge,
                ui,
                viewModel,
                navigator,
                route.sessionId,
                blockSkip = skip ?: StudyBlockSkipAction(),
                onTheme = { app.sounds.play(SoundCue.Theme, view, silent = !soundsOn) },
            ) {
                scheduling = true
            }
        }

        is LoadState.Failed -> {
            if (scheduling) return
            if (read.error == ApiError.NotFound) {
                ToToday(navigator)
            } else {
                RunLoadFailed(navigator::closeTask, onRetry = { scope.launch { app.challenges.challenges[ui.planItemId].refresh() } })
            }
        }

        LoadState.Empty -> {
            if (scheduling) return
            ToToday(navigator)
        }

        else -> {
            RunLoading(navigator::closeTask)
        }
    }
}

/** As main does, a challenge that isn't there, like one a move replaced, opens Today. */
@Composable
private fun ToToday(navigator: AppNavigator) {
    LaunchedEffect(Unit) { navigator.showRoot(AppTab.Today) }
    RunLoading(navigator::closeTask)
}

@Composable
internal fun ChallengeView(
    challenge: Challenge,
    ui: ChallengeUi,
    viewModel: ChallengeViewModel,
    navigator: AppNavigator,
    sessionId: String?,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    onTheme: () -> Unit = {},
    schedule: (() -> Unit)? = null,
) {
    val actions = remember(viewModel, navigator, sessionId, schedule) { ChallengeActions(viewModel, navigator, sessionId, schedule) }
    if (ui.writing) {
        WritingScreen(viewModel, navigator::closeTask, blockSkip)
    } else {
        IntroScreen(challenge, ui, actions, blockSkip, onTheme)
    }
}

private class ChallengeActions(
    val viewModel: ChallengeViewModel,
    val navigator: AppNavigator,
    private val sessionId: String?,
    val schedule: (() -> Unit)?,
) {
    fun close() = navigator.closeTask()

    fun toToday() = navigator.showRoot(AppTab.Today)

    fun seePlus() = navigator.open(AppRoute.Subscription)

    fun createAccount() = navigator.open(AppRoute.Login)

    fun openBlock(challenge: Challenge) {
        val blockId = challenge.blockId?.toString() ?: return
        navigator.closeTask()
        navigator.open(if (challenge.mock) AppRoute.Mock(blockId, sessionId) else AppRoute.Checkpoint(blockId, sessionId))
    }
}

@Composable
private fun WritingScreen(
    viewModel: ChallengeViewModel,
    onClose: () -> Unit,
    blockSkip: StudyBlockSkipAction,
) {
    val run by viewModel.run.collectAsStateWithLifecycle()
    TaskScaffold(onClose = onClose, actions = { TaskBlockMenu(blockSkip) }) { padding ->
        BeforeFold(Modifier.padding(padding)) { beforeFold ->
            Column(
                beforeFold
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                GenerationWait(
                    kind = GenerationKind.ChallengeQuestions,
                    run = run,
                    onRetry = viewModel::retryWriting.takeIf { viewModel.canRestart },
                    modifier = Modifier.taskColumn(),
                ) {
                    Text(
                        stringResource(R.string.challenge_writing_title),
                        modifier = Modifier.semantics { heading() },
                        style = MaterialTheme.typography.headlineSmall,
                    )
                    Text(
                        stringResource(R.string.challenge_writing_detail),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
            }
        }
    }
}

/** Shown as soon as the move is saved: it needs nothing from the moved challenge's read. */
@Composable
internal fun ChallengeMoved(
    ui: ChallengeUi,
    viewModel: ChallengeViewModel,
    navigator: AppNavigator,
) {
    val moved = ui.moved ?: return
    val day = formatDate(moved.date.toJavaLocalDate(), currentLocale(), DateStyle.WeekdayDay)
    TaskScaffold(
        onClose = navigator::closeTask,
        lonePage = true,
        bottomBar = {
            TaskActionBar {
                MoveFailed(ui)
                TaskActions { width ->
                    OutlinedButton(busy = ui.moving, onClick = viewModel::undoMove, leadingIcon = { ButtonIcon(R.drawable.ic_undo) }) {
                        Text(stringResource(R.string.challenge_undo))
                    }
                    Button(onClick = { navigator.showRoot(AppTab.Today) }, modifier = width) {
                        Text(stringResource(R.string.challenge_back_to_today))
                    }
                }
            }
        },
    ) { padding ->
        CenteredColumn(Modifier.padding(padding)) {
            // Read out whole, as main's status card is: where it went and what that left out.
            Column(
                Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    stringResource(R.string.challenge_moved_title, day),
                    modifier = Modifier.semantics { heading() },
                    style = MaterialTheme.typography.headlineSmall,
                )
                val leftOut = moved.effect?.takeIf { it.lessonsRemoved > 0 }?.let { lessonsText(it) }
                Text(
                    listOfNotNull(stringResource(R.string.challenge_moved_detail), leftOut).joinSentences(),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
        }
    }
}

@Composable
private fun CenteredColumn(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    BeforeFold(modifier) { beforeFold ->
        Column(
            beforeFold.fillMaxSize().verticalScroll(rememberScrollState()).padding(vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                Modifier.taskColumn(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                content = content,
            )
        }
    }
}

@Composable
private fun IntroScreen(
    challenge: Challenge,
    ui: ChallengeUi,
    actions: ChallengeActions,
    blockSkip: StudyBlockSkipAction,
    onTheme: () -> Unit,
) {
    val aside = asideFor(challenge)
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.onPageSpan { span = it }) {
        // An open book keeps the whole intro, what it covers and its way on included, on the page before the fold.
        val beside = aside?.takeIf { pageFold(maxWidth, span) == null }

        TaskScaffold(
            onClose = actions::close,
            actions = { if (challenge.isDuel) DuelIntroMenu(blockSkip, aside) else TaskBlockMenu(blockSkip) },
            lonePage = true,
            bottomBar = { TaskActionBar { ChallengeFooter(challenge, ui, actions) } },
            note = if (isPreparing(challenge, ui)) ({ PreparingNote(challenge.goalId, actions) }) else null,
            aside = beside?.let { TaskAside(title = it.title) { it.content(false) } },
        ) { padding ->
            CenteredColumn(Modifier.padding(padding)) {
                Intro(challenge, onTheme)
                if (!taskAsideBeside() && !challenge.isDuel) aside?.content?.invoke(true)
            }
        }
    }
}

/** A duel keeps its stage alone on a phone: what it asks opens from the header's menu, in a sheet. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DuelIntroMenu(
    blockSkip: StudyBlockSkipAction,
    aside: Aside?,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    val topics = aside?.takeIf { !taskAsideBeside() }
    TaskBlockMenu(
        blockSkip,
        other =
            topics?.let {
                { close ->
                    DropdownMenuItem(
                        text = { Text(it.title) },
                        onClick = {
                            close()
                            open = true
                        },
                        leadingIcon = { Icon(painterResource(R.drawable.ic_checklist), contentDescription = null) },
                    )
                }
            },
    )
    if (open && topics != null) {
        ModalBottomSheet(onDismissRequest = { open = false }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 32.dp)) {
                Text(
                    topics.title,
                    modifier = Modifier.semantics { heading() },
                    style = MaterialTheme.typography.titleLarge,
                )
                topics.content(false)
            }
        }
    }
}

/** What sits beside the intro from a tablet up, and under it on a phone with its own title. */
private class Aside(
    val title: String,
    val content: @Composable (titled: Boolean) -> Unit,
)

@Composable
private fun asideFor(challenge: Challenge): Aside? {
    val topicsTitle = topicsTitle(challenge)
    val name = name(challenge)
    return when {
        challenge.mock -> {
            Aside(challenge.examName ?: name) { MockDetails(challenge) }
        }

        challenge.call != null -> {
            challenge.call?.goals?.takeIf { challenge.status != Challenge.Status.DONE }?.let { goals ->
                val title = stringResource(R.string.challenge_call_goals_title)
                Aside(title) { titled ->
                    Column {
                        if (titled) SectionHeader(title)
                        goals.forEach { goal ->
                            ChecklistRow(buildAnnotatedString { append(goal.label) }, done = false, description = goal.description)
                        }
                    }
                }
            }
        }

        topicsTitle != null -> {
            Aside(topicsTitle) { titled -> Topics(challenge, if (titled) topicsTitle else null) }
        }

        else -> {
            null
        }
    }
}

@Composable
private fun name(challenge: Challenge): String =
    checkpointName(challenge.kind == Challenge.Kind.WEEKLY, challenge.kind == Challenge.Kind.FINAL_BOSS, challenge.phase)

@Composable
private fun topicsTitle(challenge: Challenge): String? =
    when {
        challenge.mock || challenge.topics.isEmpty() -> null
        challenge.kind == Challenge.Kind.WEEKLY -> stringResource(R.string.challenge_topics_weekly)
        challenge.status == Challenge.Status.DONE -> stringResource(R.string.challenge_topics_asked)
        else -> stringResource(R.string.challenge_topics_will_ask)
    }

@Composable
private fun Intro(
    challenge: Challenge,
    onTheme: () -> Unit,
) {
    val locale = currentLocale()
    val prize = formatNumber(challenge.reward.brainPower.toDouble(), locale)
    val questions =
        challenge.questions
            ?.takeIf { it > 0 }
            ?.toInt()
            ?.let { pluralStringResource(R.plurals.challenge_questions, it, it) }
    val weekly = challenge.kind == Challenge.Kind.WEEKLY
    val rematch = stringResource(R.string.session_block_rematch).takeIf { challenge.rematch }
    val result = challenge.result
    val call = challenge.call

    when {
        challenge.mock -> {
            // Named only when the mock exam is one subject: a day's name would list parts it may not ask.
            val subject =
                challenge.sections.singleOrNull()?.name?.takeIf {
                    challenge.written.isEmpty() && challenge.leftOut.none { it.part == MockLeftOut.Part.WRITTEN_IN_FULL }
                }
            IntroHeading(title = mockTitle(challenge.number ?: 1), whenText = whenText(challenge), detail = subject)
            Facts(listOfNotNull(questions, challenge.minutes?.let { formatMinutes(it.toInt(), locale) }))
        }

        call != null && challenge.status == Challenge.Status.DONE -> {
            if (weekly) {
                IntroHeading(
                    title = call.title ?: stringResource(R.string.challenge_call_title),
                    eyebrow = stringResource(R.string.conversation_weekly),
                )
            } else {
                IntroHeading(title = stringResource(R.string.challenge_call_passed))
            }
            result?.let {
                val correct = it.correct.toInt()
                Facts(listOf(pluralStringResource(R.plurals.challenge_call_result, correct, correct, it.total.toInt())))
            }
        }

        call != null -> {
            IntroHeading(
                title = call.title ?: stringResource(R.string.challenge_call_title),
                eyebrow = if (weekly) stringResource(R.string.conversation_weekly) else rematch,
                detail = stringResource(R.string.challenge_call_detail),
            )
            Facts(
                listOfNotNull(
                    stringResource(R.string.challenge_call_level, formatMinutes(call.minutes.toInt(), locale), call.level.value),
                    call.goals?.let { pluralStringResource(R.plurals.challenge_call_goals, it.size, it.size) },
                    challenge.passMark?.takeIf { !weekly && it > 0 }?.let { stringResource(R.string.challenge_call_to_win, it.toString()) },
                ),
                prize,
            )
        }

        challenge.isDuel -> {
            DuelIntro(challenge, onTheme)
        }

        else -> {
            IntroHeading(
                title = stringResource(R.string.checkpoint_weekly),
                whenText = whenText(challenge).takeIf { challenge.startTime != null },
                detail = stringResource(R.string.challenge_weekly_detail),
            )
            Facts(listOfNotNull(questions), prize)
        }
    }
}

/** "Today", "Tomorrow", a weekday this week, else the date; with its start time when it has one. */
@Composable
private fun whenText(challenge: Challenge): String? {
    val date = challenge.date?.toJavaLocalDate() ?: return null
    val locale = currentLocale()
    val days = ChronoUnit.DAYS.between(challenge.today.toJavaLocalDate(), date)
    val day =
        when {
            days <= 0 -> stringResource(R.string.challenge_today)
            days == 1L -> stringResource(R.string.challenge_tomorrow)
            days < DAYS_IN_A_WEEK -> formatDate(date, locale, DateStyle.Weekday)
            else -> formatDate(date, locale, DateStyle.WeekdayDay)
        }
    val time =
        challenge.startTime?.let {
            runCatching { LocalTime.parse(it) }.getOrNull()?.let { start ->
                formatTimeOfDay(start, locale, DateFormat.is24HourFormat(LocalContext.current))
            }
        }
    return if (time == null) day else stringResource(R.string.challenge_day_time, day, time)
}

@Composable
private fun IntroHeading(
    title: String,
    eyebrow: String? = null,
    whenText: String? = null,
    detail: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        eyebrow?.let { Eyebrow(it) }
        whenText?.let { Eyebrow(it) }
        Text(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
        detail?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge) }
    }
}

/** Its size in a line, with the [prize] in Brain Power's color and its unit's short form, which TalkBack says in full. */
@Composable
private fun Facts(
    facts: List<String>,
    prize: String? = null,
) {
    if (facts.isEmpty() && prize == null) return
    val brain = MaterialTheme.zoonk.brainText
    val amount = prize?.let { stringResource(R.string.missions_points, it) }
    val unit = stringResource(R.string.missions_brain_power_short)
    val spoken = (facts + listOfNotNull(prize?.let { stringResource(R.string.challenge_prize, it) })).factsLine()
    Text(
        buildAnnotatedString {
            append(facts.factsLine())
            amount?.let {
                if (facts.isNotEmpty()) append(FACT_SEPARATOR)
                withStyle(SpanStyle(color = brain)) { append(it) }
                append(" $unit")
            }
        },
        modifier = Modifier.semantics { contentDescription = spoken },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Main's `Callout`: a quiet note on how the challenge plays or is scored. */
@Composable
private fun RuleLine(
    text: String,
    @DrawableRes icon: Int? = null,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        icon?.let {
            Icon(
                painterResource(it),
                contentDescription = null,
                modifier = Modifier.padding(top = 2.dp).size(16.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

/** A topic group, a mock section or a written part: its name and details, with its numbers at the end. */
@Composable
private fun DetailRow(
    title: String,
    meta: String?,
    details: List<String> = emptyList(),
) {
    ListRow(
        headline = { Text(title) },
        supporting = details.takeIf { it.isNotEmpty() }?.let { lines -> { lines.forEach { Text(it) } } },
        meta = meta?.let { { Text(it) } },
    )
}

/** Rows reach past the column's margin so their words line up with the heading above them. */
@Composable
private fun DetailRows(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.bleed(LIST_ITEM_INSET), content = content)
}

@Composable
private fun DetailDivider() {
    HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
}

/** A subject's topics on one row, or a topic without a subject on its own. */
@Composable
private fun Topics(
    challenge: Challenge,
    title: String?,
) {
    val rows =
        challenge.topics
            .groupBy { it.subject }
            .flatMap { (subject, topics) ->
                val names = topics.map { it.name }.distinct()
                if (subject == null) names.map { null to listOf(it) } else listOf(subject to names)
            }
    Column {
        title?.let { SectionHeader(it) }
        DetailRows {
            rows.forEachIndexed { index, (subject, names) ->
                if (index > 0) DetailDivider()
                if (subject == null) {
                    DetailRow(names.first(), meta = null)
                } else {
                    // The topics listed under a subject already say how many; a lone topic row has no count to match.
                    DetailRow(subject, meta = null, details = listOf(names.joinToString(", ")))
                }
            }
        }
    }
}

/** A mock's sections and written parts, and how it's scored. */
@Composable
private fun MockDetails(challenge: Challenge) {
    val locale = currentLocale()
    val written = challenge.written.filter { it.asked }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (challenge.sections.size + written.size > 1) {
            DetailRows {
                challenge.sections.forEachIndexed { index, section ->
                    if (index > 0) DetailDivider()
                    val count = section.questions.toInt()
                    DetailRow(
                        section.name ?: stringResource(R.string.challenge_section_questions),
                        meta =
                            pluralStringResource(
                                R.plurals.challenge_section_size,
                                count,
                                count,
                                formatMinutes(section.minutes.toInt(), locale),
                            ),
                        details = listOfNotNull(section.tools),
                    )
                }
                written.forEach { part ->
                    DetailDivider()
                    DetailRow(
                        part.name,
                        meta = part.minutes?.let { formatMinutes(it.toInt(), locale) },
                        details =
                            listOf(
                                part.tasks
                                    .map { task -> task.count?.let { count -> "$count × ${task.description}" } ?: task.description }
                                    .factsLine(),
                            ),
                    )
                }
            }
        }
        RuleLine(scoringLine(challenge), if (challenge.netScored) R.drawable.ic_balance else R.drawable.ic_visibility_off)
    }
}

@Composable
private fun scoringLine(challenge: Challenge): String {
    val locale = currentLocale()
    val penalty = challenge.wrongPenalty
    return when {
        !challenge.netScored -> {
            stringResource(R.string.challenge_result_at_end)
        }

        penalty == 1.0 -> {
            stringResource(R.string.challenge_penalty_cancels)
        }

        else -> {
            // A guess pays off only above this chance of being right.
            val breakEven = penalty / (1 + penalty)
            stringResource(R.string.challenge_penalty_costs, formatPercent(penalty, locale), formatPercent(breakEven, locale))
        }
    }
}

@Composable
private fun ChallengeFooter(
    challenge: Challenge,
    ui: ChallengeUi,
    actions: ChallengeActions,
) {
    // A refusal is a fact about the plan this screen can't change, so the move isn't offered again.
    val movable =
        if (challenge.mock) {
            actions.schedule != null && challenge.access != Challenge.Access.PLUS_REQUIRED && challenge.date != null &&
                challenge.status in setOf(Challenge.Status.READY, Challenge.Status.UPCOMING, Challenge.Status.WAITING)
        } else {
            challenge.canMove && ui.refusal == null
        }
    val ready = challenge.status == Challenge.Status.READY && challenge.waitReason == null

    // A challenge that needs a subscription looks like any other until Start is pressed.
    var gated by rememberSaveable { mutableStateOf(false) }
    if (gated || ui.problem == StartProblem.PlusRequired) {
        ChallengeGate(challenge, actions)
        return
    }
    val groups = ui.choiceGroups
    if (groups != null) {
        ChooseOnToday(groups, onChoose = actions::toToday)
        return
    }
    if (ui.refused == Limit.SignUpRequired) {
        LimitNotice(Limit.SignUpRequired, LimitSubject.Help, onCreateAccount = actions::createAccount, onSubscribe = actions::seePlus)
        return
    }
    when (challenge.status) {
        Challenge.Status.UNKNOWN_DEFAULT_OPEN_API -> {}

        Challenge.Status.READY, Challenge.Status.STARTED -> {
            val wait = challenge.waitReason
            when {
                wait != null -> {
                    StatusLine(R.drawable.ic_calendar_clock, stringResource(R.string.challenge_opens_after_lessons))
                }

                isPreparing(challenge, ui) -> {
                    PreparingActions(challenge, ui, movable, actions)
                }

                challenge.status == Challenge.Status.READY -> {
                    StartActions(challenge, ui, movable, actions)
                }

                else -> {
                    TaskActions { width ->
                        Button(
                            busy = ui.starting,
                            onClick = actions.viewModel::start,
                            modifier = width,
                        ) { Text(stringResource(R.string.challenge_continue)) }
                    }
                }
            }
        }

        Challenge.Status.TRIED -> {
            val lessons = challenge.reinforcementLessons.toInt()
            StatusLine(
                R.drawable.ic_replay,
                if (lessons == 0) {
                    stringResource(R.string.checkpoint_retry_tomorrow)
                } else {
                    pluralStringResource(R.plurals.checkpoint_retry_after_lessons, lessons, lessons)
                },
            )
            SeeResult(challenge, actions)
        }

        Challenge.Status.DONE -> {
            SeeResult(challenge, actions)
        }

        Challenge.Status.WAITING -> {
            val empty = challenge.questions == 0L && challenge.call == null && !challenge.mock
            val upcoming = challenge.date?.let { it > challenge.today } == true
            if (empty && upcoming) {
                OpensLine(challenge)
            } else {
                val line = if (empty) R.string.challenge_not_ready else R.string.challenge_next_session
                StatusLine(R.drawable.ic_calendar_clock, stringResource(line))
            }
        }

        Challenge.Status.QUEUED, Challenge.Status.UPCOMING -> {
            OpensLine(challenge)
        }

        Challenge.Status.PLUS_REQUIRED -> {
            StartActions(challenge, ui, movable, actions) { gated = true }
        }
    }
    if (!ready) {
        MoveFailed(ui)
        if (movable) {
            TaskActions { width -> ScheduleButton(challenge, ui, actions, width) }
        }
    }
}

@Composable
private fun StartActions(
    challenge: Challenge,
    ui: ChallengeUi,
    movable: Boolean,
    actions: ChallengeActions,
    onStart: () -> Unit = actions.viewModel::start,
) {
    val refused = ui.refused?.takeUnless { limitLifted(it) }
    if (refused != null) {
        LimitNotice(
            refused,
            LimitSubject.Help,
            onCreateAccount = actions::createAccount,
            onSubscribe = actions::seePlus,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        return
    }
    when {
        ui.problem == StartProblem.Failed -> ErrorLine(stringResource(R.string.challenge_start_failed))
        ui.slow -> StatusLine(null, stringResource(R.string.challenge_start_slow))
    }
    MoveFailed(ui)
    TaskActions { width ->
        if (movable) ScheduleButton(challenge, ui, actions)
        Button(
            busy = ui.starting,
            onClick = onStart,
            modifier = width,
            enabled = !ui.moving,
        ) {
            Text(stringResource(if (challenge.mock) R.string.challenge_mock_start else R.string.challenge_start))
        }
    }
}

/** A mock whose paper is still being written: its note shows in the bar's note slot, over these actions, as on the chooser. */
private fun isPreparing(
    challenge: Challenge,
    ui: ChallengeUi,
): Boolean =
    (challenge.status == Challenge.Status.READY || challenge.status == Challenge.Status.STARTED) &&
        challenge.waitReason == null &&
        challenge.access == Challenge.Access.PREPARING &&
        ui.problem != StartProblem.PlusRequired && ui.choiceGroups == null && ui.refused != Limit.SignUpRequired

@Composable
private fun PreparingNote(
    goalId: UUID,
    actions: ChallengeActions,
) {
    MockPreparingNote(
        stringResource(R.string.mock_preparing_title),
        goalId = goalId.toString(),
        surface = "scheduledMock",
        createWait = { scope -> actions.viewModel.paperWait(scope, goalId) },
        onWritten = { actions.viewModel.challenge.refresh() },
    )
}

@Composable
private fun PreparingActions(
    challenge: Challenge,
    ui: ChallengeUi,
    movable: Boolean,
    actions: ChallengeActions,
) {
    MoveFailed(ui)
    TaskActions { width ->
        if (movable) ScheduleButton(challenge, ui, actions)
        Button(onClick = actions::toToday, modifier = width) { Text(stringResource(R.string.mock_preparing_keep_studying)) }
    }
}

/** Main's `ScheduleButton`: a mock opens its date sheet, a weekly challenge moves to Monday. */
@Composable
private fun ScheduleButton(
    challenge: Challenge,
    ui: ChallengeUi,
    actions: ChallengeActions,
    modifier: Modifier = Modifier,
) {
    val open = actions.schedule
    if (challenge.mock && open != null) {
        OutlinedButton(
            onClick = open,
            modifier = modifier,
            enabled = !ui.starting,
            leadingIcon = { ButtonIcon(R.drawable.ic_event_available) },
        ) { Text(stringResource(R.string.mock_schedule_change)) }
    } else {
        OutlinedButton(
            busy = ui.moving,
            onClick = actions.viewModel::moveToMonday,
            modifier = modifier,
            enabled = !ui.starting,
            leadingIcon = { ButtonIcon(R.drawable.ic_event_available) },
        ) { Text(stringResource(R.string.challenge_move)) }
    }
}

@Composable
private fun SeeResult(
    challenge: Challenge,
    actions: ChallengeActions,
) {
    if (challenge.blockId == null) return
    TaskActions { width ->
        Button(onClick = { actions.openBlock(challenge) }, modifier = width) { Text(stringResource(R.string.challenge_see_result)) }
    }
}

/** The challenge limit appears above Subscribe in the task bar. */
@Composable
private fun ChallengeGate(
    challenge: Challenge,
    actions: ChallengeActions,
) {
    TrackShown(AnalyticsEvent.SubscriptionGateShown)
    GateWords(
        title = stringResource(if (challenge.mock) R.string.challenge_mock_gate else R.string.challenge_call_gate),
        line = stringResource(R.string.challenge_call_gate_line).takeUnless { challenge.mock },
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
    TaskActions { width ->
        Button(onClick = actions::seePlus, modifier = width) { Text(stringResource(R.string.subscription_subscribe)) }
    }
}

@Composable
private fun OpensLine(challenge: Challenge) {
    val date = challenge.date
    val text =
        if (date == null) {
            stringResource(R.string.challenge_opens_after_lessons)
        } else {
            val days =
                ChronoUnit.DAYS
                    .between(challenge.today.toJavaLocalDate(), date.toJavaLocalDate())
                    .toInt()
                    .coerceAtLeast(1)
            if (days == 1) {
                stringResource(R.string.challenge_opens_tomorrow)
            } else {
                pluralStringResource(R.plurals.challenge_opens_in, days, days)
            }
        }
    StatusLine(R.drawable.ic_calendar_clock, text)
}

@Composable
private fun MoveFailed(ui: ChallengeUi) {
    val locale = currentLocale()
    val text =
        when (val refusal = ui.refusal) {
            MoveRefusal.BeforeNextMonday -> {
                stringResource(R.string.challenge_move_before_monday)
            }

            MoveRefusal.MockCollision -> {
                stringResource(R.string.challenge_move_collision)
            }

            MoveRefusal.NoRoom -> {
                stringResource(R.string.challenge_move_no_room)
            }

            is MoveRefusal.Unfunded -> {
                stringResource(
                    R.string.challenge_move_unfunded,
                    formatMinutes(refusal.minutes, locale),
                    formatDate(refusal.date.toJavaLocalDate(), locale),
                )
            }

            null -> {
                if (ui.moveFailed) stringResource(R.string.challenge_change_failed) else return
            }
        }
    ErrorLine(text)
}

@Composable
private fun ErrorLine(text: String) {
    Text(
        text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Where it stands, read out when it changes. */
@Composable
private fun StatusLine(
    @DrawableRes icon: Int?,
    text: String,
) {
    Row(
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Top,
    ) {
        icon?.let {
            Icon(
                painterResource(it),
                contentDescription = null,
                modifier = Modifier.size(18.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

private const val DAYS_IN_A_WEEK = 7
