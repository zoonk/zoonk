package com.zoonk.android.feature.buddy

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fitInside
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.layout.WindowInsetsRulers
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.settings.BuddyEditor
import com.zoonk.android.feature.today.GoalMistakes
import com.zoonk.android.feature.tutor.TutorAccess
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorPage
import com.zoonk.android.feature.tutor.TutorPanel
import com.zoonk.android.feature.tutor.TutorRoutes
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.rememberTutor
import com.zoonk.android.feature.tutor.rememberTutorAccess
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.OnVisitEnd
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyEnergyState
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyGlassesPicker
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.rememberBuddyActorState
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.DestructiveButton
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.api.models.BuddyStatus
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.launch
import java.util.UUID

/** `/buddy`: the buddy and its day over the goal's conversations, or its offer to start a goal. */
@Composable
fun BuddyScreen(
    route: AppRoute.Buddy,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val status by app.buddy.status.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val coroutines = rememberCoroutineScope()

    TabRootScaffold { padding ->
        // The keyboard covers the navigation bar, which imePadding() would leave as a gap above it.
        Box(Modifier.fillMaxSize().padding(padding).fitInside(WindowInsetsRulers.Ime.current)) {
            val read = status
            val learner = summary.value
            when {
                read is LoadState.Loaded && learner != null -> {
                    val goalId = learner.tutoredGoalId
                    if (goalId == null) {
                        BuddyGoalStart(read.value, route.ask, app, navigator)
                    } else {
                        BuddyPage(read.value, goalId, route, app, navigator)
                    }
                }

                read is LoadState.Failed || summary is LoadState.Failed -> {
                    LoadFailedMessage(
                        onRetry = {
                            coroutines.launch {
                                if (read is LoadState.Failed) app.buddy.status.refresh()
                                if (summary is LoadState.Failed) app.learnerSummary.summary.refresh()
                            }
                        },
                    )
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

/** The buddy tutors the goal the tabs show, unless it's archived or only a quick explanation. */
private val LearnerSummary.tutoredGoalId: String?
    get() =
        goals
            .firstOrNull { it.id == activeGoalId }
            ?.takeIf { it.status != LearnerSummaryGoal.Status.ARCHIVED && it.kind != LearnerSummaryGoal.Kind.EXPLAIN }
            ?.id
            ?.toString()

/**
 * The goal's open conversation beside the list of its others: in the pane where there's room, and
 * in a sheet from the title row where there isn't. A guest, who can't ask, has neither.
 */
@Composable
fun BuddyPage(
    status: BuddyStatus,
    goalId: String,
    route: AppRoute.Buddy,
    app: AppContainer,
    navigator: AppNavigator,
    access: TutorAccess = rememberTutorAccess(app),
) {
    val vm = viewModel { BuddyViewModel(app.learningProfile, app.tutor, createSavedStateHandle()) }
    val look = status.look()
    val name = buddyName(look.kind, status.buddy.name)
    val face = rememberBuddyActorState()
    val mistakes by remember(goalId) { app.today.mistakes[UUID.fromString(goalId)] }.collectShown()
    var editing by rememberSaveable { mutableStateOf(false) }
    var listing by rememberSaveable { mutableStateOf(false) }
    val coroutines = rememberCoroutineScope()
    // Only while awake: asleep it naps on, and glowing it's already beaming.
    val react: (BuddyAct) -> Unit = { act -> if (look.energyState == BuddyEnergyState.Awake) coroutines.launch { face.play(act) } }
    val composer = remember { FocusRequester() }
    val asks = access == TutorAccess.Ask
    val listRead = if (asks) remember(goalId) { app.tutor.conversations[goalId] }.collectShown().value else null
    val list = listRead?.value
    val hasConversations = list?.conversations?.isNotEmpty() == true
    // A guest's conversation is only the buddy's hello: it's never read or sent, so it's named here.
    val guestConversation = rememberSaveable(goalId) { UUID.randomUUID().toString() }
    val conversationId = if (asks) vm.openConversation(goalId) else guestConversation

    OnVisitEnd(vm, goalId, onEnd = vm::endVisit)
    LaunchedEffect(goalId, list, asks) { if (asks) vm.choose(goalId, route, list) }

    val routes =
        TutorRoutes(
            createAccount = { navigator.open(AppRoute.Login) },
            signIn = { navigator.open(AppRoute.Login) },
            subscribe = { navigator.open(AppRoute.Subscription) },
            open = navigator::open,
            startCall = app.conversations,
        )
    val tutor = conversationId?.let { rememberTutor(TutorScope.Plan(goalId, it), app) }
    val threadRead = tutor?.thread?.collectShown()?.value
    val state = tutor?.state?.collectAsStateWithLifecycle()?.value
    val sending = state?.asking == true
    val turns = threadRead?.value?.turns.orEmpty()
    val answering = sending || state?.answeringId != null || turns.any { it.isInProgress }
    var confirming by rememberSaveable(goalId, conversationId) { mutableStateOf(false) }
    if (confirming && conversationId != null && turns.isNotEmpty()) {
        AlertDialog(
            onDismissRequest = { if (!vm.deleting) confirming = false },
            title = { Text(stringResource(R.string.buddy_delete_title)) },
            text = {
                Column {
                    Text(stringResource(R.string.buddy_delete_message), style = LocalTextStyle.current.balanced())
                    TextButton(onClick = {
                        confirming = false
                        navigator.open(AppRoute.Memory)
                    }, enabled = !vm.deleting) { Text(stringResource(R.string.buddy_page_remembers, name)) }
                    if (vm.deleteFailure.value == conversationId) {
                        Text(
                            stringResource(R.string.buddy_delete_failed),
                            Modifier.semantics {
                                liveRegion = LiveRegionMode.Polite
                            },
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { confirming = false }, enabled = !vm.deleting) { Text(stringResource(R.string.buddy_delete_cancel)) }
            },
            confirmButton = {
                DestructiveButton(onClick = { vm.deleteConversation(goalId, conversationId) }, enabled = !answering, busy = vm.deleting) {
                    Text(stringResource(R.string.buddy_delete_confirm))
                }
            },
        )
    }
    val rows =
        list?.let {
            val unsent = threadRead?.value?.turns.isNullOrEmpty() && !sending && it.conversations.none { row -> row.id == conversationId }
            BuddyConversationRows(it, openId = conversationId.takeUnless { unsent }, vm.loadingMore, vm.moreFailed)
        }
    val unreadable = asks && vm.isUnreadable(goalId, route.conversationId, threadRead)
    LaunchedEffect(unreadable, goalId, conversationId, list) {
        if (unreadable && conversationId != null) vm.unreadable(goalId, conversationId, list)
    }
    val conversationTaps =
        BuddyConversationTaps(
            open = { vm.show(goalId, it) },
            startNew = { if (rows?.openId != null) vm.startNew(goalId) },
            showMore = { vm.showMore(goalId) },
        )

    if (tutor != null) {
        LaunchedEffect(tutor) {
            val ask = vm.takeAsk(conversationId) ?: return@LaunchedEffect
            if (tutor.draft.text.isEmpty()) tutor.draft.setTextAndPlaceCursorAtEnd(ask)
        }
    }

    PageWithSupportingPane(
        supportingPane = if (asks) ({ rows?.let { BuddyConversationsPane(it, conversationTaps) } }) else null,
    ) { beside ->
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.widthIn(max = BUDDY_COLUMN_WIDTH).weight(1f)) {
                val talked = sending || !threadRead?.value?.turns.isNullOrEmpty()
                val pinHeader = talked && !isLargeText()
                val header: @Composable () -> Unit = {
                    BuddyHeader(
                        look,
                        talked = talked,
                        if (pinHeader) Modifier.padding(horizontal = 16.dp) else Modifier,
                        face = face,
                        energy = {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                itemVerticalAlignment = Alignment.CenterVertically,
                            ) {
                                BuddyCollectionDoor(status.collection) { navigator.open(AppRoute.Collection) }
                                BuddyEnergyMark(status.energy.current, name, compact = talked) {
                                    navigator.open(AppRoute.StatsEnergy)
                                }
                            }
                        },
                        nameMenu = {
                            BuddyNameMenu(
                                status,
                                name,
                                onEdit = { editing = true },
                                onDelete =
                                    if (asks && turns.isNotEmpty()) {
                                        (
                                            {
                                                vm.deleteFailure.clear()
                                                confirming = true
                                            }
                                        )
                                    } else {
                                        null
                                    },
                                deleteEnabled = !answering && !vm.deleting,
                                onConversations = if (asks && !beside && hasConversations) ({ listing = true }) else null,
                                navigator,
                            )
                        },
                    )
                }
                if (pinHeader) header()
                val page =
                    TutorPage(
                        greeting = stringResource(R.string.buddy_page_greeting, name),
                        suggestions = suggestions(hasToday = status.today != null, mistakes = mistakes),
                        placeholder = stringResource(R.string.buddy_page_placeholder),
                        greetingAction = if (status.buddy.picked) null else ({ PickBuddyButton { editing = true } }),
                        onAsked = { react(BuddyAct.Glance) },
                        onAnswered = { react(BuddyAct.Smile) },
                        composerFocus = composer,
                        header = header.takeUnless { pinHeader },
                    )
                when {
                    tutor != null && !unreadable -> {
                        key(conversationId) {
                            TutorPanel(tutor, access, TutorIdentity(name, look), routes, Modifier.weight(1f), page = page)
                        }
                    }

                    listRead is LoadState.Failed -> {
                        LoadFailedMessage(onRetry = { coroutines.launch { app.tutor.conversations[goalId].refresh() } })
                    }

                    else -> {
                        PageLoading()
                    }
                }
            }
        }
        // Where the pane shows the list, a sheet left open from a narrower window has ended.
        LaunchedEffect(beside) { if (beside) listing = false }
        if (listing && !beside && rows != null) BuddyConversationsSheet(rows, conversationTaps, onDismiss = { listing = false })
    }

    BuddyChanges(vm, status, look, editing = editing, closeEditor = { editing = false })
}

/** The name editor, its own asker: its save closes it or says it didn't. */
@Composable
internal fun BuddyChanges(
    vm: BuddyViewModel,
    status: BuddyStatus,
    look: BuddyLook,
    editing: Boolean,
    closeEditor: () -> Unit,
) {
    if (editing) {
        VisitOf(vm.editor)
        ActOn(vm.editorSaved) { closeEditor() }
        BuddyEditor(
            look = look,
            name = status.buddy.name.orEmpty(),
            knownKind = look.kind.key == status.buddy.kind.value,
            knownGlasses = look.glasses.key == status.buddy.glasses.value,
            isSaving = vm.isSaving,
            saveFailed = vm.editorSaveFailed,
            onClose = closeEditor,
            onSave = vm::saveEdit,
        )
    }
}

/** None until the mistakes are read, so the last one doesn't change under the learner's finger. */
@Composable
private fun suggestions(
    hasToday: Boolean,
    mistakes: LoadState<GoalMistakes>,
): List<TutorSuggestion> {
    if (mistakes is LoadState.Idle || mistakes is LoadState.Loading) return emptyList()

    val hasMistake = (mistakes.value?.total ?: 0) > 0

    return listOf(
        TutorSuggestion(stringResource(if (hasToday) R.string.tutor_suggest_why else R.string.buddy_page_suggest_next)),
        TutorSuggestion(stringResource(R.string.buddy_page_suggest_known)),
        TutorSuggestion(stringResource(if (hasMistake) R.string.buddy_page_suggest_mistake else R.string.buddy_page_suggest_focus)),
    )
}

@Composable
private fun PickBuddyButton(onPick: () -> Unit) {
    OutlinedButton(onClick = onPick) {
        Text(stringResource(R.string.buddy_page_choose))
    }
}

/**
 * Main's `BuddyNameMenu`: the buddy's name, opening what's the buddy's own: who it is, its collection,
 * what it remembers, its weekly summary, and on a phone the past conversations a wide window shows beside.
 */
@Composable
private fun BuddyNameMenu(
    status: BuddyStatus,
    name: String,
    onEdit: () -> Unit,
    onDelete: (() -> Unit)?,
    deleteEnabled: Boolean,
    onConversations: (() -> Unit)?,
    navigator: AppNavigator,
) {
    var open by rememberSaveable { mutableStateOf(false) }

    Box {
        val editLabel =
            if (status.buddy.picked) {
                stringResource(
                    R.string.buddy_page_change,
                    name,
                )
            } else {
                stringResource(R.string.buddy_page_choose)
            }
        BuddyNameButton(name, onOpen = { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(editLabel) },
                onClick = {
                    open = false
                    onEdit()
                },
                leadingIcon = {
                    Icon(painterResource(if (status.buddy.picked) R.drawable.ic_edit else R.drawable.ic_mood), contentDescription = null)
                },
            )
            DropdownMenuItem(
                text = { Text(stringResource(R.string.collection_title)) },
                onClick = {
                    open = false
                    navigator.open(AppRoute.Collection)
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_eyeglasses), contentDescription = null) },
            )
            DropdownMenuItem(
                text = { Text(stringResource(R.string.buddy_page_remembers, name)) },
                onClick = {
                    open = false
                    navigator.open(AppRoute.Memory)
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_psychology), contentDescription = null) },
            )
            HorizontalDivider()
            onConversations?.let {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.buddy_page_past_conversations)) },
                    onClick = {
                        open = false
                        it()
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_forum), contentDescription = null) },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.buddy_page_weekly_summary)) },
                onClick = {
                    open = false
                    navigator.open(AppRoute.Logbook)
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_event_note), contentDescription = null) },
            )
            if (onDelete != null) {
                HorizontalDivider()
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.buddy_delete), color = MaterialTheme.colorScheme.error) },
                    leadingIcon = {
                        Icon(
                            painterResource(R.drawable.ic_delete),
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                        )
                    },
                    enabled = deleteEnabled,
                    onClick = {
                        open = false
                        onDelete()
                    },
                )
            }
        }
    }
}

internal val BUDDY_COLUMN_WIDTH = 720.dp
