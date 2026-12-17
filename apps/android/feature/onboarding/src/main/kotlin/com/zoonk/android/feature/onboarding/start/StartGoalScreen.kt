package com.zoonk.android.feature.onboarding.start

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.MAX_PASTED_TEXT_LENGTH
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.goalStartLimit
import com.zoonk.android.feature.onboarding.lifted
import com.zoonk.android.feature.onboarding.setup.SETUP_COLUMN_WIDTH
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.feature.wait.LocalTryLessons
import com.zoonk.android.feature.wait.SampleLessons
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.rememberSampleLessons
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.QuestionPanel
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.OnboardingFirstLesson
import com.zoonk.api.models.OnboardingResumeResume.OnboardingResumeResumeGoalValue
import com.zoonk.api.models.PathGoalUnderstanding
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.SampleLesson
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.launch

@Composable
fun StartGoalScreen(
    route: AppRoute.StartGoal,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    StartGoalScreen(
        route,
        app.onboarding,
        app.subscriptions.allowance,
        sessionKey = signedIn?.session?.localId,
        canAttach = signedIn?.isGuest == false,
        navigator,
        sampleLessons = rememberSampleLessons(app.sampleLessons),
    )
}

/** [sessionKey] names the session the screen shows, null for a visitor; material needs an account ([canAttach]). */
@Composable
fun StartGoalScreen(
    route: AppRoute.StartGoal,
    store: OnboardingStore,
    allowance: Resource<AllowanceResponse>,
    sessionKey: String?,
    canAttach: Boolean,
    navigator: AppNavigator,
    sampleLessons: List<SampleLesson> = emptyList(),
) {
    val analytics = LocalEventTracker.current
    val vm =
        viewModel { StartGoalViewModel(store, createSavedStateHandle(), route.goal, route.draftId, route.planId, analytics, route.attach) }
    val hasSession = sessionKey != null
    LaunchedEffect(sessionKey, canAttach) { vm.followSession(sessionKey, hasAccount = canAttach) }
    if ((canAttach || vm.flow.owner != null) && vm.flow.owner != sessionKey) return
    val caps by allowance.collectShown()
    val upFront = caps.value?.goalStartLimit().takeIf { vm.confirmed == null }
    val language = currentLocale().language
    val screen = vm.flow.screen
    val materialRead =
        vm.unsent?.takeIf { screen == StartScreen.Entry || screen == StartScreen.Intent }?.let { material ->
            val read by key(material) { material.read.collectShown() }
            LaunchedEffect(material, read) {
                read.value?.let {
                    material.restore(
                        it,
                        vm.composer,
                        untouched =
                            vm.flow.screen == StartScreen.Entry && vm.words.text.isBlank(),
                    )
                }
            }
            read
        }
    // While the sign-up line shows under the box, it's the one line about accounts: the free-start note gives way.
    val signUpShown = !canAttach && screen == StartScreen.Entry && (vm.signUpAsked || vm.composer.chips.isNotEmpty())
    val actions =
        StartActions(
            createAccount = { navigator.open(AppRoute.Login) },
            subscribe = { navigator.open(AppRoute.Subscription) },
            openPlan = { navigator.open(AppRoute.Plan()) },
            toSetup = { goalId ->
                navigator.closeSection()
                navigator.open(AppRoute.GoalSetup(goalId))
            },
            toExplanation = { goalId ->
                navigator.closeSection()
                navigator.open(AppRoute.Explain(goalId))
            },
        )
    VisitOf(vm.visit)
    ActOn(vm.created) { created ->
        // Lesson 1 or a lesson to try opens over the goal's wait, where its end and Back lead.
        val over =
            when (val opens = created.opens) {
                GoalOpens.Play -> {
                    created.firstLesson?.takeIf { it.status == OnboardingFirstLesson.Status.READY }?.let {
                        AppRoute.Lesson(
                            it.id.toString(),
                        )
                    }
                }

                is GoalOpens.Sample -> {
                    AppRoute.Lesson(opens.lessonId, tried = AppRoute.Lesson.Tried(created.id))
                }

                else -> {
                    null
                }
            }
        when (created.opens) {
            GoalOpens.Explanation -> {
                actions.toExplanation(created.id)
            }

            else -> {
                val setup = AppRoute.GoalSetup(created.id, tailor = created.opens == GoalOpens.Tailor)
                if (vm.confirmed == null) navigator.closeSection()
                navigator.open(setup)
                over?.let(navigator::open)
            }
        }
    }
    val backInFlow: (() -> Unit)? =
        when (screen) {
            StartScreen.Questions -> {
                vm::leaveQuestions
            }

            StartScreen.Intent -> {
                { vm.backToBox() }
            }

            is StartScreen.Sending -> {
                { vm.backToEntry(screen.words) }
            }

            is StartScreen.Draft -> {
                {
                    val draft =
                        store.drafts[screen.id]
                            .state.value.value
                    if (draft == null) vm.backToEntry("") else vm.editDraft(draft)
                }
            }

            else -> {
                null
            }
        }

    // While a goal is being made from the card, Back waits with the card's other controls (system, bar and
    // predictive back alike), so the goal is made once and its setup opens from the card the learner confirmed.
    val creating = vm.isCreating || vm.savingEdit != null
    BackHandler(enabled = backInFlow != null || creating) { if (!creating) backInFlow?.invoke() }

    val draft =
        (screen as? StartScreen.Draft)?.let {
            store.drafts[it.id]
                .collectShown()
                .value.value
        }
    val materialStep = screen == StartScreen.Intent || screen == StartScreen.Questions
    val showSteps = !materialStep && showsHowItWorks(upFront, draft, hasMaterial = vm.composer.chips.isNotEmpty())
    val tried =
        TryLessons(sampleLessons, play = { navigator.open(AppRoute.Lesson(it.lesson.id.toString(), tried = AppRoute.Lesson.Tried())) })
    CompositionLocalProvider(LocalTryLessons provides tried) {
        PageScaffold(
            columnWidth = SETUP_COLUMN_WIDTH,
            supportingPane = showSteps,
            onBack = { if (!creating) backInFlow?.invoke() ?: navigator.back() },
            backEnabled = !creating,
            actions = {
                when {
                    draft != null && draft.choiceGoals() != null && !vm.editsCard -> {
                        TextButton(
                            onClick = { vm.editCard(true) },
                            enabled = !creating,
                            edge = ButtonEdge.End,
                        ) { Text(stringResource(R.string.onboarding_edit)) }
                    }

                    !hasSession -> {
                        TextButton(
                            onClick = { navigator.open(AppRoute.Login) },
                            edge = ButtonEdge.End,
                        ) { Text(stringResource(R.string.gate_log_in)) }
                    }
                }
            },
        ) { padding ->
            if (materialStep) {
                BeforeFold(Modifier.padding(padding).consumeWindowInsets(padding)) { beforeFold ->
                    Box(beforeFold) {
                        SetupColumn {
                            MaterialSyncNotice(vm)
                            if (screen == StartScreen.Questions) {
                                MaterialQuestions(vm, language, actions)
                            } else {
                                IntentChoice(vm, store, language)
                            }
                        }
                    }
                }
                return@PageScaffold
            }
            BeforeFold(Modifier.padding(padding).consumeWindowInsets(padding)) { beforeFold ->
                PageWithSupportingPane(
                    supportingPane =
                        if (showSteps) {
                            (
                                {
                                    HowItWorks(
                                        done = if (screen is StartScreen.Draft) 1 else 0,
                                        freeNote =
                                            !canAttach && !signUpShown,
                                    )
                                }
                            )
                        } else {
                            null
                        },
                    modifier = if (showSteps) Modifier else beforeFold,
                ) { paneBeside ->
                    SetupColumn {
                        when {
                            upFront == GoalLimitReason.Guest && screen == StartScreen.Entry -> {
                                GuestGoalEntry(store, actions, onBackToToday = { navigator.showRoot(AppTab.Today) })
                            }

                            upFront == GoalLimitReason.ActiveGoals && screen == StartScreen.Entry -> {
                                GoalLimitScreen(onSubscribe = actions.subscribe, onOpenPlan = actions.openPlan)
                            }

                            screen == StartScreen.Entry && materialRead is LoadState.Failed -> {
                                MaterialSyncNotice(vm, loadFailed = true)
                            }

                            screen == StartScreen.Entry && (materialRead == LoadState.Idle || materialRead == LoadState.Loading) -> {
                                PageLoading()
                            }

                            screen == StartScreen.Entry -> {
                                Entry(
                                    vm,
                                    store,
                                    route,
                                    canAttach,
                                    language,
                                    actions,
                                    freeNote = !canAttach && !paneBeside && !signUpShown,
                                    uploads = vm.composer.shownUploads(caps.value),
                                )
                            }

                            screen is StartScreen.Sending -> {
                                UnderstandingWait(
                                    screen.goal,
                                    GenerationRun(),
                                    onRetry = null,
                                    since = vm.flow.waitStartedAt,
                                    attemptId = vm.flow.attemptId,
                                    onboardingId = (vm.flow.screen as? StartScreen.Draft)?.id,
                                )
                            }

                            screen is StartScreen.Draft -> {
                                MaterialSyncNotice(vm)
                                Draft(vm, store, screen.id, hasSession, canAttach, upFront, language, actions)
                                if (draft != null && vm.flow.editingMaterial) {
                                    MaterialEditor(vm, store, draft, language, vm.composer.shownUploads(caps.value), actions)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.GuestGoalEntry(
    store: OnboardingStore,
    actions: StartActions,
    onBackToToday: () -> Unit,
) {
    val resume by store.resume.collectShown()
    val fresh by store.resume.freshState.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val read = resume.value
    when {
        fresh is LoadState.Loaded && read != null -> {
            val goal = read.resume as? OnboardingResumeResumeGoalValue
            if (goal == null) {
                GuestGoalGate(actions.createAccount, onBackToToday)
            } else {
                LaunchedEffect(goal.value.goalId) { actions.toSetup(goal.value.goalId.toString()) }
            }
        }

        fresh is LoadState.Failed -> {
            LoadFailedMessage(onRetry = { scope.launch { store.resume.refresh() } })
        }

        else -> {
            PageLoading()
        }
    }
}

private class StartActions(
    val createAccount: () -> Unit,
    val subscribe: () -> Unit,
    val openPlan: () -> Unit,
    val toSetup: (String) -> Unit,
    val toExplanation: (String) -> Unit,
)

@Composable
private fun ColumnScope.Entry(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    route: AppRoute.StartGoal,
    canAttach: Boolean,
    language: String,
    actions: StartActions,
    freeNote: Boolean,
    uploads: ShownAllowance?,
) {
    val composer = vm.composer
    val resolver = LocalContext.current.contentResolver
    val words = remember { FocusRequester() }
    val paperclip = remember { FocusRequester() }
    val moveFocus = rememberMoveFocus()
    var returnToBox by remember { mutableStateOf(false) }
    val remove = { key: String ->
        vm.removeAttached(key)
        returnToBox = true
    }
    // At the upload limit the paperclip leaves the box: the limit shows under it, untapped.
    val canUpload = composer.canUpload(uploads)
    val showsPaperclip = !canAttach || canUpload
    if (returnToBox) {
        LaunchedEffect(Unit) {
            // Wait for a full box to re-enable the paperclip. Enter on another chip's ✕ would remove it too.
            moveFocus(if (showsPaperclip && !composer.isFull) paperclip else words)
            returnToBox = false
        }
    }
    var openText by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { vm.takeHandedOver(canAttach, canUpload, language) }

    OnboardingHeading(
        stringResource(R.string.onboarding_start_title),
        if (route.planId != null) stringResource(R.string.onboarding_start_description_shared) else null,
    )

    val shown = followedChips(store.sources, composer.chips, vm.gone)
    val hasMaterial = composer.chips.isNotEmpty()
    GoalBox(
        state = vm.words,
        onSubmit = { typed -> if (!canAttach && hasMaterial) actions.createAccount() else vm.submit(typed, language) },
        canSubmitEmpty = hasMaterial,
        submitLabel = if (hasMaterial) stringResource(R.string.onboarding_continue) else null,
        hiddenLabel = if (hasMaterial) stringResource(R.string.goal_box_label) else null,
        buttonBeside = false,
        isSubmitting = vm.heldGoal != null || vm.isRegistering,
        focusRequester = words,
        pinSubmit = { button -> OnboardingActions { TaskActions(content = button) } },
        leading =
            if (showsPaperclip) {
                {
                    AttachButton(
                        onFile = { file, preview ->
                            vm.addFile(file, language, preview)
                            returnToBox = true
                        },
                        modifier = Modifier.focusMoveTarget(paperclip),
                        enabled = !composer.isFull,
                        onSignUp = vm::askSignUp.takeUnless { canAttach },
                        openAtStart = vm.opensAttach,
                    )
                }
            } else {
                null
            },
        attachments =
            if (shown.isNotEmpty()) {
                {
                    Box {
                        MaterialChips(
                            shown,
                            onRemove = remove,
                            onOpen = { openText = it },
                        )
                        ComposerAnnouncements(composer)
                    }
                }
            } else {
                null
            },
        onPasteMaterial = { vm.paste(it, canAttach, canUpload, language) },
        onReceiveFiles = { uris -> vm.receivePictures(uris.map { resolver.picked(it) to it.toString() }, canAttach, canUpload, language) },
    )

    vm.heldGoal?.let { held ->
        // Sent once the material on its way is added, so the goal carries it.
        if (!composer.isAdding) LaunchedEffect(held) { vm.sendHeld(language) }
    }

    ComposerNotes(composer, uploads, canAttach, vm.signUpAsked, actions.createAccount, actions.subscribe)
    UnreadableNote(shown)
    MaterialSyncNotice(vm)

    GoalErrorAlert(vm.replacementError ?: vm.entryError, actions.createAccount, actions.openPlan, actions.subscribe)

    if (freeNote) StartFreeNote()

    // A goal waiting on its material goes as the box shows it: nothing here changes it meanwhile.
    val waiting = vm.heldGoal != null || vm.isRegistering
    val lessons = LocalTryLessons.current
    if (!hasMaterial && lessons != null) SampleLessons(lessons.lessons, onPlay = lessons.play, enabled = !waiting)

    val open = openText?.let { key -> composer.chips.find { it.key == key && it.text != null } }
    if (openText != null && open == null) LaunchedEffect(openText) { openText = null }
    open?.let { chip ->
        val text = requireNotNull(chip.text)
        val current = vm.words.text.trimEnd()
        val fits = (if (current.isBlank()) 0 else current.length + 1) + text.length <= MAX_GOAL_LENGTH
        HeldTextSheet(
            text = text,
            canPutBack = fits && !waiting,
            onPutBack = {
                openText = null
                vm.putBack(chip.key)
                words.requestFocus()
            },
            onRemove = {
                openText = null
                remove(chip.key)
            },
            onDismiss = { openText = null },
        )
    }
}

@Composable
private fun MaterialSyncNotice(
    vm: StartGoalViewModel,
    loadFailed: Boolean = false,
) {
    val material = vm.unsent ?: return
    if (!loadFailed && material.failure == null) return
    val message = if (loadFailed) R.string.onboarding_material_load_failed else R.string.onboarding_material_save_failed
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            stringResource(message),
            modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
        if (material.failure != UnsentMaterial.Failure.Conflict) {
            TextButton(onClick = material::retry) { Text(stringResource(R.string.load_failed_try_again)) }
        }
    }
}

/** Material sent with no words: what the learner wants from it, one tap; Back returns to the box with all of it. */
@Composable
private fun ColumnScope.IntentChoice(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    language: String,
) {
    VisitOf(vm.intentVisit)
    val notes = stringResource(R.string.onboarding_my_notes)
    val titles = vm.composer.chips.joinToString(", ") { it.title.ifBlank { notes } }
    val exam = stringResource(R.string.onboarding_material_goal_exam, titles)
    val understand = stringResource(R.string.onboarding_material_goal_understand, titles)
    var picked by rememberSaveable { mutableStateOf<MaterialIntent?>(null) }

    OnboardingHeading(stringResource(R.string.onboarding_intent_title))
    MaterialChips(followedChips(store.sources, vm.composer.chips))
    ChoiceList(
        choices =
            listOf(
                Choice(
                    MaterialIntent.Exam,
                    stringResource(R.string.onboarding_intent_exam),
                    stringResource(R.string.onboarding_intent_exam_description),
                ),
                Choice(
                    MaterialIntent.Understand,
                    stringResource(R.string.onboarding_intent_understand),
                    stringResource(R.string.onboarding_intent_understand_description),
                ),
                Choice(
                    MaterialIntent.Questions,
                    stringResource(R.string.onboarding_intent_questions),
                    stringResource(R.string.onboarding_intent_questions_description),
                ),
            ),
        value = null,
        label = stringResource(R.string.onboarding_intent_label),
        readOnly = vm.isRegistering,
        busyValue = picked.takeIf { vm.isRegistering },
        onChange = { intent ->
            picked = intent
            vm.pick(intent, if (intent == MaterialIntent.Exam) exam else understand, language)
        },
    )
}

@Composable
private fun ColumnScope.UnderstandingWait(
    goal: String?,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    since: Long? = null,
    attemptId: String? = null,
    onboardingId: String? = null,
) {
    com.zoonk.android.data
        .TrackVisibleWait("understanding", "curriculum", onboardingId = onboardingId, attemptId = attemptId)
    goal?.let { TypedGoal(it) }
    GenerationWait(kind = GenerationKind.Understanding, run = run, onRetry = onRetry, since = since) {
        OnboardingHeading(
            stringResource(R.string.onboarding_understanding_title),
        )
    }
}

@Composable
private fun ColumnScope.Draft(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    id: String,
    hasSession: Boolean,
    hasAccount: Boolean,
    upFront: GoalLimitReason?,
    language: String,
    actions: StartActions,
) {
    val resource = store.drafts[id]
    val state by resource.collectShown()
    // A draft not read since a create this device didn't learn the outcome of is waiting for its read again.
    val fresh by resource.freshState.collectAsStateWithLifecycle()

    when (val shown = state) {
        is LoadState.Loaded -> {
            if (fresh is LoadState.Failed && vm.confirmed == null) {
                LoadFailedMessage(onRetry = vm::readDraftAgain)
            } else {
                DraftContent(vm, shown.value, rereading = fresh !is LoadState.Loaded, hasAccount, upFront, language, actions)
            }
        }

        is LoadState.Failed -> {
            if (shown.error == ApiError.NotFound) {
                LaunchedEffect(id) { vm.backToEntry("") }
            } else {
                LoadFailedMessage(onRetry = { vm.reloadRead() })
            }
        }

        LoadState.Empty -> {
            LaunchedEffect(id) { vm.backToEntry("") }
        }

        LoadState.Idle, LoadState.Loading -> {
            // Only a signed-in learner's own draft can be read; anyone else starts from their words.
            if (!hasSession) LaunchedEffect(id) { vm.backToEntry("") }
            UnderstandingWait(
                goal = null,
                run = GenerationRun(),
                onRetry = null,
                since = vm.flow.waitStartedAt,
                attemptId = vm.flow.attemptId,
                onboardingId = (vm.flow.screen as? StartScreen.Draft)?.id,
            )
        }
    }
}

@Composable
private fun ColumnScope.DraftContent(
    vm: StartGoalViewModel,
    draft: PathOnboardingDraft,
    rereading: Boolean,
    hasAccount: Boolean,
    upFront: GoalLimitReason?,
    language: String,
    actions: StartActions,
) {
    val goalId = draft.goalId
    val confirmed = vm.confirmed
    if (goalId != null && confirmed == null && !rereading && !vm.isCreating) {
        LaunchedEffect(goalId) { actions.toSetup(goalId.toString()) }
        return
    }

    LaunchedEffect(draft.id, draft.status, draft.generationId) { vm.follow(draft) }
    LaunchedEffect(draft.id, draft.status) {
        vm.settle(draft, language) { read, question -> explanationInput(read, question, language) }
    }
    LaunchedEffect(draft.activeGoalsLeft) { vm.readRoom(draft.activeGoalsLeft) }

    val back = { vm.editDraft(draft) }
    val limit = vm.draftLimit?.takeUnless { it.lifted() }

    when (val understanding = draft.understanding) {
        is PathGoalUnderstanding.PathGoalUnderstandingUnknownValue -> {
            return
        }

        null -> {
            when {
                limit != null -> {
                    TypedGoal(draft.prompt)
                    OnboardingHeading(stringResource(R.string.onboarding_understanding_title))
                    GoalErrorAlert(limit, actions.createAccount, actions.openPlan, actions.subscribe)
                }

                vm.readFailed -> {
                    UnderstandingWait(
                        draft.prompt,
                        failedRun(GenerationFailure.Connection),
                        onRetry = vm::reloadRead,
                        attemptId = vm.flow.attemptId,
                        onboardingId = draft.id.toString(),
                    )
                }

                draft.status == PathOnboardingDraft.Status.UNDERSTANDING && draft.generationId != null -> {
                    val run by vm.follower.run.collectAsStateWithLifecycle()
                    val canRetry = run.failure == GenerationFailure.Connection || vm.follower.canRestart
                    UnderstandingWait(
                        draft.prompt,
                        run,
                        onRetry =
                            vm::retryRun.takeIf {
                                canRetry
                            },
                        since = vm.flow.waitStartedAt,
                        attemptId = vm.flow.attemptId,
                        onboardingId =
                            (vm.flow.screen as? StartScreen.Draft)
                                ?.id,
                    )
                }

                else -> {
                    val failure =
                        if (draft.status ==
                            PathOnboardingDraft.Status.FAILED
                        ) {
                            GenerationFailure.Generation
                        } else {
                            GenerationFailure.NotStarted
                        }
                    if (vm.isRetrying) {
                        UnderstandingWait(
                            draft.prompt,
                            GenerationRun(),
                            onRetry = null,
                            since = vm.flow.waitStartedAt,
                            attemptId = vm.flow.attemptId,
                            onboardingId = (vm.flow.screen as? StartScreen.Draft)?.id,
                        )
                    } else {
                        UnderstandingWait(
                            draft.prompt,
                            failedRun(failure),
                            onRetry = vm::retryRead,
                            attemptId = vm.flow.attemptId,
                            onboardingId = draft.id.toString(),
                        )
                    }
                }
            }
        }

        is PathGoalUnderstanding.PathGoalUnderstandingGoalsValue -> {
            val room = if (confirmed == null) draft.activeGoalsLeft else confirmed.activeGoalsLeft
            GoalErrorAlert(vm.replacementError, actions.createAccount, actions.openPlan, actions.subscribe)
            val input = understoodGoalsInput(understanding.value, room, draft.timeZone)
            val choice = draft.copy(activeGoalsLeft = room).offersChoice(understanding.value.goals) && !draft.materialUnread()
            val goal = understanding.value.goals.firstOrNull()
            if (choice && !vm.editsCard && goal != null) {
                val shownError = vm.creationError?.takeUnless { it.lifted() }
                val plusLimit =
                    listOfNotNull((shownError as? GoalError.Limit)?.reason, upFront.takeIf { it != GoalLimitReason.ActiveGoals })
                        .firstOrNull { it.isPlusLimit }
                        ?.takeUnless { GoalError.Limit(it).lifted() }
                GoalChoice(
                    goal = goal,
                    draft = draft,
                    lessons = LocalTryLessons.current?.lessons.orEmpty(),
                    creating = vm.creatingStart.takeIf { vm.isCreating || (rereading && confirmed == null) },
                    error = shownError,
                    plusLimit = plusLimit,
                    onStart = { vm.confirm(input, it) },
                    onCreateAccount = actions.createAccount,
                    onOpenPlan = actions.openPlan,
                    onSubscribe = actions.subscribe,
                )
            } else {
                UnderstoodScreen(
                    goal = draft.prompt,
                    understanding = understanding.value,
                    activeGoalsLeft = room,
                    timeZone = draft.timeZone,
                    material = draft.sources,
                    materialMissing = draft.materialMissing,
                    onEditMaterial = {
                        if (hasAccount) vm.editMaterial(draft) else actions.createAccount()
                    },
                    hasAccount = hasAccount,
                    isCreating = vm.isCreating || (rereading && confirmed == null),
                    error = vm.creationError,
                    goalLimit = upFront,
                    onConfirm = { vm.confirm(input) },
                    edits = FactEdits(vm.editing, vm.savingEdit, vm.failedEdit, vm::edit, vm::revise),
                    onRewrite = { vm.rewrite(draft, it, language) },
                    onCreateAccount = actions.createAccount,
                    onSubscribe = actions.subscribe,
                    onOpenPlan = actions.openPlan,
                    onDone = { vm.editCard(false) }.takeIf { choice },
                )
            }
        }

        is PathGoalUnderstanding.PathGoalUnderstandingExplainValue -> {
            ExplainGoal(
                goal = draft.prompt,
                question = understanding.value.question,
                isStarting = vm.isOpeningExplanation(draft) || rereading,
                error = vm.creationError,
                onStart = { vm.create(explanationInput(draft, understanding.value.question, language), GoalOpens.Explanation) },
                onCreateAccount = actions.createAccount,
                onOpenPlan = actions.openPlan,
                onSubscribe = actions.subscribe,
            )
        }

        is PathGoalUnderstanding.PathGoalUnderstandingInstrumentValue -> {
            val instrument = understanding.value.instrument
            val title = stringResource(R.string.onboarding_musicianship_title, instrument)
            val subject = stringResource(R.string.onboarding_musicianship_subject)
            InstrumentGoal(
                goal = draft.prompt,
                instrument = instrument,
                isStarting = vm.isCreating || rereading,
                error = vm.creationError,
                waitlist = vm.waitlist,
                isJoining = vm.isJoining,
                onStartMusicianship = { vm.create(musicianshipInput(draft, instrument, title, subject, language), GoalOpens.Setup) },
                onJoinWaitlist = { vm.joinWaitlist(instrument, language) },
                onCreateAccount = actions.createAccount,
                onOpenPlan = actions.openPlan,
                onSubscribe = actions.subscribe,
            )
        }

        is PathGoalUnderstanding.PathGoalUnderstandingStatusValue -> {
            if (understanding.value.status == com.zoonk.api.models.PathGoalUnderstandingStatus.Status.UNSAFE) {
                DeclinedGoal(draft.prompt, back)
            } else {
                UnclearGoal(draft.prompt, understanding.value.unclearReason) { vm.rewrite(draft, it, language) }
            }
        }
    }
}

@Composable
private fun MaterialEditor(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    draft: PathOnboardingDraft,
    language: String,
    uploads: ShownAllowance?,
    actions: StartActions,
) {
    VisitOf(vm.materialEditVisit)
    val resolver = LocalContext.current.contentResolver
    val composer = vm.composer
    val shown = followedChips(store.sources, composer.chips, vm.gone)
    val retained = draft.sources.filterNot { it.readStatus == SourceReadStatus.UNREADABLE }.map { it.id.toString() }
    val replacement = shown.any { it.chip.key !in retained && it.status != ChipStatus.Unreadable }
    val canUpload = composer.canUpload(uploads)
    val typed = vm.materialWords.text.isNotBlank()
    val ready = !composer.isAdding && vm.gone.isEmpty() && if (typed) !composer.isFull else replacement
    val save = { if (ready) vm.saveMaterial(draft, language) }
    TitledSheet(
        title = stringResource(R.string.onboarding_row_material),
        onDismiss = { vm.dismissMaterial(draft) },
        footer = {
            Button(
                onClick = save,
                modifier = Modifier.fillMaxWidth(),
                enabled = ready,
                busy = vm.isRegistering,
                size = ButtonSize.Large,
            ) {
                Text(stringResource(R.string.onboarding_save))
            }
        },
    ) {
        GoalBox(
            state = vm.materialWords,
            onSubmit = { save() },
            modifier = Modifier.padding(vertical = 4.dp),
            canSubmitEmpty = replacement,
            isSubmitting = vm.isRegistering,
            placeholder = stringResource(if (canUpload) R.string.research_upload_placeholder else R.string.onboarding_your_text),
            hiddenLabel = stringResource(R.string.onboarding_row_material),
            buttonBeside = false,
            pinSubmit = {},
            wordsStyle = MaterialTheme.typography.bodyLarge,
            maxLength = MAX_PASTED_TEXT_LENGTH,
            leading =
                if (canUpload) {
                    {
                        AttachButton(
                            onFile = { file, preview -> vm.addFile(file, language, preview) },
                            enabled = !composer.isFull && !vm.isRegistering,
                        )
                    }
                } else {
                    null
                },
            attachments =
                if (shown.isNotEmpty()) {
                    { MaterialChips(shown, onRemove = vm::removeAttached.takeUnless { vm.isRegistering }) }
                } else {
                    null
                },
            onPasteMaterial = { vm.paste(it, true, canUpload, language) },
            onReceiveFiles = { uris -> vm.receivePictures(uris.map { resolver.picked(it) to it.toString() }, true, canUpload, language) },
        )
        ComposerAnnouncements(composer)
        ComposerNotes(composer, uploads, true, false, actions.createAccount, actions.subscribe)
        UnreadableNote(shown)
        GoalErrorAlert(vm.entryError, actions.createAccount, actions.openPlan, actions.subscribe)
    }
}

private fun failedRun(failure: GenerationFailure) = GenerationRun(status = GenerationRun.Status.Failed, failure = failure)

@Composable
private fun ColumnScope.MaterialQuestions(
    vm: StartGoalViewModel,
    language: String,
    actions: StartActions,
) {
    val ask = { vm.ask(language) }

    OnboardingHeading(stringResource(R.string.onboarding_questions_title), stringResource(R.string.onboarding_intent_questions_description))

    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        vm.turns.forEach { turn ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                TypedGoal(turn.question)
                MaterialAnswer(turn.outcome, actions.createAccount, actions.subscribe)
            }
        }
        // Asked at once, its answer pending while the material is still being read or the answer is on its way.
        vm.asking?.let { asked ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                TypedGoal(asked)
                Row(
                    modifier = Modifier.semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.onboarding_questions_reading), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }

    // Main's `mt-auto`: on a short transcript the panel waits at the page's bottom, by the thumb and the keyboard.
    Spacer(Modifier.weight(1f))
    val label = stringResource(R.string.onboarding_your_question)
    QuestionPanel(
        state = vm.question,
        onAsk = ask,
        isAsking = vm.isAsking,
        label = label,
        placeholder = label,
        askLabel = stringResource(R.string.onboarding_ask),
        maxLength = MAX_QUESTION_LENGTH,
    )
}

/**
 * Main's `OnboardingHowItWorks`: the way to a first lesson as the learner's own progress. The [done] steps are checked and
 * muted, and the one they're on stands out, so the aside says where they are.
 */
@Composable
private fun HowItWorks(
    done: Int,
    freeNote: Boolean,
) {
    val steps =
        listOf(
            R.string.onboarding_how_it_works_say,
            R.string.onboarding_how_it_works_play,
            R.string.onboarding_how_it_works_follow,
        )
    val current = stringResource(R.string.onboarding_how_it_works_current)
    val finished = stringResource(R.string.lessons_done)
    Column(Modifier.padding(horizontal = pageMargin(), vertical = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.onboarding_how_it_works))
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            steps.forEachIndexed { index, step ->
                if (index > 0) ListDivider()
                ListRow(
                    headline = {
                        Text(
                            stringResource(step),
                            color = if (index < done) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified,
                            fontWeight = if (index == done) FontWeight.Medium else FontWeight.Normal,
                        )
                    },
                    stateDescription =
                        when {
                            index < done -> finished
                            index == done -> current
                            else -> null
                        },
                    lead = {
                        if (index < done) {
                            DoneMark()
                        } else {
                            Text((index + 1).toString(), style = MaterialTheme.typography.labelMedium.withTabularFigures())
                        }
                    },
                )
            }
        }
        if (freeNote) StartFreeNote()
    }
}

@Composable
private fun StartFreeNote() {
    Text(
        stringResource(R.string.onboarding_start_free),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
    )
}

/** Core's `MAX_MATERIAL_QUESTION_LENGTH`: as long as a goal, so the words a goal was sent with can be asked. */
private const val MAX_QUESTION_LENGTH = 2000

/** Material may be for a question. Wait until the draft is a plan before showing the steps. */
private fun showsHowItWorks(
    upFront: GoalLimitReason?,
    draft: PathOnboardingDraft?,
    hasMaterial: Boolean,
): Boolean =
    upFront != GoalLimitReason.ActiveGoals &&
        (!hasMaterial || draft != null) &&
        draft?.understanding !is PathGoalUnderstanding.PathGoalUnderstandingExplainValue

/** The goals a draft offers the choice for, read as the scaffold needs them; null for the card. */
private fun PathOnboardingDraft.choiceGoals(): List<com.zoonk.api.models.PathUnderstoodGoal>? =
    (understanding as? PathGoalUnderstanding.PathGoalUnderstandingGoalsValue)
        ?.value
        ?.goals
        ?.takeIf { goalId == null && offersChoice(it) && !materialUnread() }
