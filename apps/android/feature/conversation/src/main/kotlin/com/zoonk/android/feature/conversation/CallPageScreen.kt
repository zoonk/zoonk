package com.zoonk.android.feature.conversation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.speaking.CallsPaused
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.HeldSlot
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.api.models.CallPage
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationIntro
import kotlinx.coroutines.launch
import java.util.UUID

internal enum class CallLock(
    @param:StringRes val title: Int,
    @param:StringRes val line: Int? = null,
) {
    Challenge(R.string.conversation_challenge_gate_title, R.string.conversation_challenge_gate_line),
    Planned(R.string.conversation_challenge_gate_title),
    Longer(R.string.conversation_longer_calls_gate),
    Exam(R.string.speaking_gate),
}

internal val LanguageConversation.lockReason get() =
    when {
        kind == LanguageConversation.Kind.CHECKPOINT -> CallLock.Challenge
        planned == true -> CallLock.Planned
        kind == LanguageConversation.Kind.PRACTICE -> CallLock.Longer
        else -> CallLock.Exam
    }

@Composable
internal fun CallPageScreen(
    route: AppRoute.Call,
    app: AppContainer,
    navigator: AppNavigator,
    ask: @Composable (TutorScope.Call) -> Unit,
) {
    val model =
        viewModel {
            val source =
                CallPreparation(
                    kind = CallPreparation.Kind.entries.first { it.value == route.kind },
                    goalId = route.goalId?.let(UUID::fromString),
                    chapterId = route.chapterId?.let(UUID::fromString),
                    task = route.task,
                    scenarioId = route.scenarioId?.let(UUID::fromString),
                )
            CallPageModel(source, app.conversations, source.goalId?.takeIf { source.isChoosing }?.let { app.speaking.units[it] })
        }
    val exits = rememberConversationExits(navigator)
    CallPageContent(model, exits) { id, opened, preview ->
        ConversationEntry(id, app, exits, ask, opened?.startWith, expected = opened?.expected, preview = preview)
    }
}

@Composable
internal fun CallPageContent(
    model: CallPageModel,
    exits: ConversationExits,
    conversation: @Composable (UUID, OpenedCall?, CallPage?) -> Unit,
) {
    CallVisit(model.visit)
    val opened = model.opened
    if (opened != null) {
        conversation(opened.conversationId, opened, null)
        return
    }
    val writing by model.writing.generationId.collectAsStateWithLifecycle()
    if (writing != null) {
        CallWait(model, exits)
        return
    }
    val scope = rememberCoroutineScope()
    val resource = model.page
    key(resource) {
        val load by resource.collectShown()
        when (val read = load) {
            is LoadState.Loaded -> {
                val page = read.value
                val id = page.conversationId
                val intro = page.intro
                when {
                    id != null -> conversation(id, null, page)
                    intro != null -> PracticeIntro(model, page, intro, exits)
                    else -> PreparingCall(model, page.title, exits, page)
                }
            }

            is LoadState.Failed -> {
                if (read.error == ApiError.NotFound) {
                    NotFound(exits)
                } else {
                    TaskScaffold(onClose = exits::close) {
                        LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, modifier = Modifier.padding(it))
                    }
                }
            }

            LoadState.Empty -> {
                NotFound(exits)
            }

            else -> {
                TaskScaffold(onClose = exits::close) { PageLoading(Modifier.padding(it)) }
            }
        }
    }
}

@Composable
private fun PracticeIntro(
    model: CallPageModel,
    page: CallPage,
    intro: LanguageConversationIntro,
    exits: ConversationExits,
) {
    val call = page.call
    var minutes by rememberSaveable(page.previewId, call.minutes, call.plusMinutes) { mutableLongStateOf(call.defaultMinutes) }
    val launcher =
        rememberCallLauncher(model.permission, intro, page.previewId) { microphone ->
            model.call(microphone, intro, minutes)
        }
    val limited = (model.refusal as? CallStart.Limited)?.limit ?: call.offeredLimit()
    val blocked = (limited != null && !limitLifted(limited)) || call.paused || model.refusal == CallStart.Paused
    val lengths: @Composable () -> Unit = {
        if (!blocked && call.minutes.isNotEmpty()) {
            LengthChoices(call, minutes) {
                if (!model.busy) {
                    minutes = it
                    model.changeLength()
                }
            }
        }
    }
    CallIntro(
        intro,
        onClose = exits::close,
        lengths = lengths,
        actions = {
            CallAccess(page, model.refusal, exits, CallLock.Longer, minutes in call.plusMinutes) {
                if (!launcher.micBlocked && call.plusMinutes.isNotEmpty()) {
                    GateWords(stringResource(CallLock.Longer.title), null, Modifier.reservesRoom())
                }
                CallStartActions(
                    launcher,
                    intro.character.name,
                    starting = model.busy,
                    failed = model.refusal == CallStart.Failed,
                    label = stringResource(R.string.conversation_call, intro.character.name),
                )
            }
        },
    )
}

@Composable
@Suppress("MainActionInPage") // Placed in a call's bar, under what stands in the way.
internal fun CallAccess(
    page: CallPage?,
    refusal: CallStart?,
    exits: ConversationExits,
    type: CallLock,
    locked: Boolean = false,
    choosingSituation: Boolean = false,
    action: @Composable () -> Unit,
) {
    val limit = (refusal as? CallStart.Limited)?.limit ?: page?.call?.offeredLimit()
    val subscribe = { exits.open(AppRoute.Subscription) }
    val plus = page?.plusRequired == true || refusal == CallStart.PlusRequired || locked
    HeldSlot(gated = plus || limit != null) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when {
                page?.call?.paused == true || refusal == CallStart.Paused -> {
                    CallsPaused()
                }

                limit != null && !limitLifted(limit) -> {
                    val writing = choosingSituation && page?.call?.limit == null && !limit.needsAccount
                    val words = limitWords(limit, if (writing) LimitSubject.Help else LimitSubject.Calls)
                    GateWords(words.title, words.line)
                    if (limit.needsAccount) {
                        TaskActions { main ->
                            LogInAction(onClick = { exits.open(AppRoute.Login) })
                            Button(onClick = { exits.open(AppRoute.Login) }, modifier = main) {
                                Text(stringResource(R.string.limit_create_account))
                            }
                        }
                    } else if (limit.hasWayOn) {
                        Button(onClick = subscribe, modifier = Modifier.barAction()) {
                            Text(stringResource(R.string.subscription_subscribe))
                        }
                    }
                }

                plus -> {
                    TrackShown(AnalyticsEvent.SubscriptionGateShown)
                    GateWords(
                        stringResource(type.title),
                        type.line?.let { stringResource(it) },
                        Modifier.semantics {
                            liveRegion =
                                LiveRegionMode.Polite
                        },
                    )
                    Button(onClick = subscribe, modifier = Modifier.barAction()) {
                        Text(stringResource(R.string.subscription_subscribe))
                    }
                }

                else -> {
                    action()
                }
            }
        }
    }
}

@Composable
internal fun PreparingCall(
    model: CallPageModel,
    title: String,
    exits: ConversationExits,
    page: CallPage? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    type: CallLock = CallLock.Exam,
) {
    val writing by model.writing.generationId.collectAsStateWithLifecycle()
    if (writing != null) {
        CallWait(model, exits)
        return
    }
    val choose = model.source.isChoosing
    val text = rememberTextFieldState()
    var draftId by rememberSaveable(text.text.toString().trim()) { mutableStateOf<UUID?>(null) }
    val read = if (choose) model.topics?.collectShown()?.value else null
    if (read == LoadState.Idle || read == LoadState.Loading) {
        TaskScaffold(onClose = exits::close) { PageLoading(Modifier.padding(it)) }
        return
    }
    val heading = if (choose) stringResource(R.string.speaking_topic_title) else title
    CallFrame(
        title = {},
        onClose = exits::close,
        lonePage = true,
        blockSkip = blockSkip.copy(busy = blockSkip.busy || model.busy),
        bottomBar = {
            CallAccess(page, model.refusal, exits, type, choosingSituation = choose) {
                if (model.refusal == CallStart.Failed) {
                    InlineFailure(stringResource(R.string.conversation_start_failed))
                }
                Button(
                    busy = model.busy,
                    enabled = !choose || text.text.isNotBlank(),
                    modifier = Modifier.barAction(),
                    onClick = {
                        val source = model.source
                        if (choose) {
                            val id = draftId ?: UUID.randomUUID().also { draftId = it }
                            model.prepare(source.copy(situation = text.text.toString().trim(), scenarioId = id))
                        } else {
                            model.prepare(source)
                        }
                    },
                ) { Text(stringResource(R.string.steps_continue)) }
            }
        },
    ) {
        item("title") {
            Column(Modifier.callItem()) {
                Text(heading, Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
            }
        }
        if (choose) {
            val topics = read?.value
            item("situation") {
                Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        state = text,
                        modifier = Modifier.fillMaxWidth().semantics { contentDescription = heading },
                        enabled = !model.busy,
                        placeholder = { Text(stringResource(R.string.speaking_topic_placeholder)) },
                        maxLength = MAX_SITUATION,
                        lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 3),
                    )
                    topics?.personal?.let { last ->
                        TopicRow(last.title, R.drawable.ic_edit) {
                            exits.replace(AppRoute.Call("personal", topics.goalId.toString(), scenarioId = last.scenarioId.toString()))
                        }
                    }
                }
            }
            topics?.earlier?.takeIf { it.isNotEmpty() }?.let { units ->
                item("lessons") {
                    Column(Modifier.callItem().padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SectionHeader(stringResource(R.string.speaking_from_lessons))
                        Column(Modifier.dividedRows()) {
                            units.forEachIndexed { index, unit ->
                                if (index > 0) HorizontalDivider()
                                TopicRow(unit.title, R.drawable.ic_call) {
                                    exits.replace(AppRoute.Call("practice", topics.goalId.toString(), unit.chapterId.toString()))
                                }
                            }
                        }
                    }
                }
            }
        } else {
            unwrittenCall(model.source.kind, page)
        }
    }
}

@Composable
private fun TopicRow(
    title: String,
    @DrawableRes icon: Int,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { Text(title) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leading = { MarkIcon(icon) },
        onClick = onClick,
    )
}

/** Main's `UnwrittenCall`: what a call is about while its situation isn't written yet. */
private fun LazyListScope.unwrittenCall(
    kind: CallPreparation.Kind,
    page: CallPage?,
) {
    val topics = page?.topics.orEmpty()
    when (kind) {
        CallPreparation.Kind.PRACTICE -> {
            item("description") {
                Text(
                    stringResource(R.string.conversation_about_unit),
                    Modifier.callItem(),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        CallPreparation.Kind.SPEAKING_MOCK, CallPreparation.Kind.EXAM_SPEAKING -> {
            if (topics.isEmpty()) return
            item("topics") {
                Column(Modifier.callItem()) {
                    val activity = page?.activity
                    val labels = if (activity == null) topics else listOf(taskActivity(activity, topics.first()))
                    SectionHeader(stringResource(R.string.conversation_practice_topics))
                    labels.forEach { ChecklistRow(AnnotatedString(it), done = false) }
                }
            }
        }

        else -> {}
    }
}

@Composable
private fun CallWait(
    model: CallPageModel,
    exits: ConversationExits,
) {
    CallFrame(title = {}, onClose = exits::close, lonePage = true) {
        item("waiting") {
            WritingWait(model.writing, hint = null, modifier = Modifier.callItem()) {
                Text(stringResource(R.string.conversation_getting_ready), Modifier.pageTitle(), style = MaterialTheme.typography.titleLarge)
                Text(stringResource(R.string.conversation_opens_here), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/** The learner still says what the call is about. */
private val CallPreparation.isChoosing get() = kind == CallPreparation.Kind.PERSONAL && scenarioId == null

private const val MAX_SITUATION = 240
