package com.zoonk.android.feature.player

import androidx.activity.compose.LocalActivity
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RichTooltip
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.IntState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableIntState
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.SaveableStateHolder
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.ceremonies.CertificatesMoment
import com.zoonk.android.feature.ceremonies.MomentAfterCeremony
import com.zoonk.android.feature.ceremonies.MomentCeremony
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.DaySkill
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonNotice
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.PrimaryLabel
import com.zoonk.android.feature.player.engine.isNumberAnswer
import com.zoonk.android.feature.player.engine.isReadStep
import com.zoonk.android.feature.player.engine.lessonMap
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.language.PromptAudio
import com.zoonk.android.feature.player.language.PromptAudioBarButton
import com.zoonk.android.feature.player.language.PromptAudioEffect
import com.zoonk.android.feature.player.language.rememberLessonLanguage
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.AskSimpler
import com.zoonk.android.feature.player.steps.FillingColumn
import com.zoonk.android.feature.player.steps.LessonMapView
import com.zoonk.android.feature.player.steps.LocalAskSimpler
import com.zoonk.android.feature.player.steps.LocalBoardMisses
import com.zoonk.android.feature.player.steps.LocalPrimaryFocus
import com.zoonk.android.feature.player.steps.LocalScreenWork
import com.zoonk.android.feature.player.steps.LocalStepChecked
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.SpokenRecordAction
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.StepKeys
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.player.steps.StepView
import com.zoonk.android.feature.player.steps.UpdateAppButton
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.player.steps.isUnsupported
import com.zoonk.android.feature.player.steps.lessonBarNote
import com.zoonk.android.feature.player.steps.offersDontKnow
import com.zoonk.android.feature.player.steps.recordsInBar
import com.zoonk.android.feature.player.steps.rememberBoardMisses
import com.zoonk.android.feature.player.steps.rememberScreenWork
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.session.SkipStudyBlockItem
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.tutor.ScreenHelp
import com.zoonk.android.feature.tutor.TutorOffer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LocalAnswerArrives
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.LocalRevealPage
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.RevealPage
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.isRoomyBar
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.components.revealPage
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BAR_GAP
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.api.models.FinishedChapter
import com.zoonk.api.models.LearnerSummaryBuddy
import kotlinx.coroutines.launch
import kotlin.math.abs

typealias FinishedChapterSlot = @Composable (FinishedChapter) -> Unit

/** Where the player leads: other features' routes, over the lesson or in its place. */
interface LessonPlayerExits {
    fun close()

    fun open(route: AppRoute)

    /** Closes the lesson and opens [route] where it was. */
    fun replace(route: AppRoute)
}

/** The column every screen of the lesson reads in, centered on wide windows. */
@Composable
internal fun LessonColumn(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        Column(
            modifier = Modifier.taskColumn(),
            verticalArrangement = Arrangement.spacedBy(COLUMN_SPACING),
            content = content,
        )
    }
}

/** For a screen with one decision, such as a gate or a wait. */
@Composable
fun LessonColumnBeforeFold(content: @Composable ColumnScope.() -> Unit) {
    BeforeFold { beforeFold -> LessonColumn(beforeFold.padding(vertical = 24.dp), content) }
}

/**
 * A [LessonColumn] as tall as the view at least ([FillingColumn]). A page of a spread [align]s its
 * column toward the split, so on a very wide window the pages still meet there.
 */
@Composable
private fun StepColumn(
    modifier: Modifier,
    align: Alignment.Horizontal = Alignment.CenterHorizontally,
    content: @Composable () -> Unit,
) {
    FillingColumn(modifier.wrapContentWidth(align).taskColumn(), COLUMN_SPACING, content)
}

private val COLUMN_SPACING = 20.dp

@Composable
fun LessonPlayer(
    lesson: PlayableLesson,
    state: LessonPlayerState?,
    ending: LessonEnding,
    viewModel: LessonPlayerViewModel,
    exits: LessonPlayerExits,
    navigator: AppNavigator,
    endSlot: LessonEndSlot? = null,
    buddy: LearnerSummaryBuddy? = null,
    ceremony: MomentCeremony? = null,
    tutor: LessonTutor? = null,
    certificatesMoment: CertificatesMoment? = null,
    finishedChapter: FinishedChapterSlot? = null,
    onReportSaveFailure: () -> Unit = {},
    bookmark: (@Composable () -> Unit)? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    stepReport: FeedbackSheet? = null,
    /** The Sounds switch in the "…" menu, while the learner's preference has loaded. */
    soundsEnabled: Boolean? = null,
) {
    val screen = remember(state) { state?.screen() }
    val ownEnd =
        endSlot?.takeIf {
            state?.completion?.status == CompletionStatus.Saving ||
                state?.completion?.status == CompletionStatus.Saved
        }
    val language = rememberLessonLanguage(lesson.language, lesson.targetLanguage, onAudioToggle = viewModel::act)
    val shownStep = screen?.step?.takeIf { state?.run !is LessonRun.Refused }
    androidx.lifecycle.compose.LifecycleResumeEffect(viewModel, shownStep != null) {
        if (shownStep != null) viewModel.firstSceneVisible()
        onPauseOrDispose {}
    }
    val promptStep = shownStep?.takeIf { viewModel.todayChoicesRead }
    language.prompt?.let { PromptAudioEffect(promptStep, state, viewModel.cantTalk, viewModel.cantListen, it) }
    val activity = LocalActivity.current
    LifecycleStartEffect(viewModel) {
        viewModel.resume()
        viewModel.resendUnsaved()
        viewModel.retryFailedFinish()
        onStopOrDispose { if (activity?.isChangingConfigurations != true) viewModel.leave() }
    }
    val stepKeys = remember(viewModel) { StepKeys() }
    val actions =
        remember(viewModel) {
            object : StepActions {
                override fun engage() = viewModel.act()

                override fun select(answer: LessonAnswer?) {
                    engage()
                    viewModel.select(answer)
                }

                override fun restoreAnswer(answer: LessonAnswer) = viewModel.restoreAnswer(answer)

                override fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = stepKeys.takePicks(pick)

                override fun takeNumberKeys(keys: ((Int) -> Boolean)?) = stepKeys.takeNumbers(keys)

                override fun runPrimary() {
                    val screen = viewModel.state.value?.screen() ?: return
                    val primary = screen.primary?.takeIf { it.enabled } ?: return

                    when {
                        primary.reveals -> screen.step?.let { dontKnow(it.id) }
                        primary.isCheck -> viewModel.check()
                        primary.label == PrimaryLabel.TryAgain -> viewModel.dispatch(LessonAction.TryAgain)
                        else -> viewModel.dispatch(LessonAction.Continue)
                    }
                }

                override fun dontKnow(stepId: String) = viewModel.dispatch(LessonAction.DontKnow(stepId))

                override fun explainFirst() = viewModel.dispatch(LessonAction.ExplainFirst)

                override val cantTalk get() = viewModel.cantTalk

                override fun setCantTalk(chosen: Boolean) {
                    engage()
                    viewModel.setCantTalk(chosen)
                }

                override val cantListen get() = viewModel.cantListen

                override fun setCantListen(chosen: Boolean) {
                    engage()
                    viewModel.setCantListen(chosen)
                }

                override suspend fun gradeSpoken(
                    stepId: String,
                    recording: VoiceRecording,
                ) = viewModel.gradeSpoken(stepId, recording)

                override fun exampleLine(stepId: String) = viewModel.exampleLine(stepId)
            }
        }
    val focus = remember { FocusRequester() }
    val primaryFocus = remember { FocusRequester() }
    val barKeys = remember { TaskBarKeys() }
    val canvasWork = rememberSaveableStateHolder()
    var asking by rememberSaveable { mutableStateOf(false) }
    // Ask opened beside the screen on an open book sits on the page after the fold, so it hides while the device is closed.
    var askedOnSpread by rememberSaveable { mutableStateOf(false) }
    // A suggestion the help beside a teaching screen put in the buddy's composer, or "I didn't get this" asked at once,
    // until the buddy takes it.
    var offerId by rememberSaveable { mutableStateOf<String?>(null) }
    var offerAsked by rememberSaveable { mutableStateOf(false) }
    // Main's offer to ask the buddy stops for a question once it's turned down or the buddy is asked about it.
    var closedOffers by rememberSaveable { mutableStateOf(emptyList<String>()) }
    val stepId = screen?.step?.id
    val closeOffer = { if (stepId != null) closedOffers = closedOffers + stepId }
    val ask = { onSpread: Boolean ->
        asking = true
        askedOnSpread = onSpread
        closeOffer()
    }
    val touches = remember { mutableIntStateOf(0) }
    val offer: (@Composable () -> Unit)? =
        if (tutor == null || stepId in closedOffers) {
            null
        } else {
            {
                val spread = spreadShows()
                AskBuddyOffer(tutor.identity, onAsk = { ask(spread) }, onDismiss = closeOffer)
            }
        }
    // After two misses on one idea, the ask button offers another way to explain it, ready in the buddy's composer.
    val nudged = screen?.struggleOffer != null && tutor?.suggestions?.any { it.id == SIMPLER_SUGGESTION } == true && stepId !in closedOffers
    val help: (@Composable (simplerOnScreen: Boolean) -> Unit)? =
        tutor?.takeIf { it.canAsk }?.let { buddy ->
            { simplerOnScreen ->
                val spread = spreadShows()
                ScreenHelp(buddy.identity, buddy.suggestions.filterNot { simplerOnScreen && it.id == SIMPLER_SUGGESTION }) { suggestion ->
                    offerId = suggestion?.id
                    offerAsked = false
                    ask(spread)
                }
            }
        }
    val askSimpler: ((Boolean) -> Unit)? =
        tutor?.takeIf { it.canAsk }?.let { buddy ->
            { onSpread ->
                offerId = buddy.suggestions.firstOrNull { it.id == SIMPLER_SUGGESTION }?.id
                offerAsked = true
                ask(onSpread)
            }
        }
    val unsent = screen?.unsentAnswer == true
    val backDispatcher = LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    // Escape leaves as back does, so leaving with an unsent answer asks first.
    val leave = { backDispatcher?.onBackPressed() ?: exits.close() }
    val missing = (state?.run as? LessonRun.Refused)?.refusal == LessonRefusal.NotFound
    val shown =
        state
            ?.takeIf {
                it.run !is LessonRun.Refused && screen?.primary != null
            }?.shownVerdict(viewModel.cantTalk, viewModel.cantListen)
    val screenKey = screen?.step?.let { "${it.id}:${state?.position}" }
    val boardMisses = rememberBoardMisses(screenKey.orEmpty())
    val hasRecap = state != null && remember(state) { state.screenRecap() } != null
    val explains = shown?.explains(lesson.language, boardMisses.value != null, hasRecap) == true
    var explaining by rememberSaveable { mutableStateOf<String?>(null) }
    val explainOpen = explains && screenKey != null && explaining == screenKey
    val tracker = LocalEventTracker.current
    val explainRow = remember { FocusRequester() }
    val openExplain: () -> Unit = {
        explaining = screenKey
        shown?.let { tracker.track(AnalyticsEvent.AnswerExplained(lesson.id, it.step.kind.mainName(), it.verdict.mainName())) }
    }
    val closeExplain: () -> Unit = {
        explaining = null
        explainRow.requestFocus()
    }
    val askButton: @Composable () -> Unit = {
        val spread = spreadShows()
        // A screen that already offers help keeps the ask quiet; the buddy can't see one the app can't show.
        if (state != null && screen != null) {
            tutor
                ?.takeUnless {
                    screen.step?.isUnsupported == true ||
                        (
                            screen.step?.content is StepContent.Explanation &&
                                (
                                    (spread && help != null) ||
                                        (!language.languages.isLanguageLesson && askSimpler != null)
                                )
                        )
                }?.askButton
                ?.invoke(
                    state.tutorScope(screen),
                    asking && (spread || !askedOnSpread),
                    tutor.suggestions.firstOrNull { it.id == offerId }?.let { TutorOffer(it, offerAsked) },
                    nudged,
                    {
                        offerId = null
                        offerAsked = false
                    },
                ) { open ->
                    if (open) {
                        if (nudged) {
                            offerId = SIMPLER_SUGGESTION
                            offerAsked = false
                        }
                        ask(spread)
                    } else {
                        asking = false
                    }
                }
        }
    }

    SpreadScreen(
        result = state?.phase == LessonPhase.Completed && state.run !is LessonRun.Refused,
        spreads = state?.run !is LessonRun.Refused,
    ) {
        TaskScaffold(
            onClose = exits::close,
            modifier =
                Modifier
                    .focusRequester(focus)
                    .focusable()
                    .pointerInput(Unit) { countTouches(touches) }
                    .onPreviewKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown) touches.intValue++
                        false
                    }.onKeyEvent { event ->
                        // A shortcut acts once per press, as main's do: a held number key would otherwise sort every card.
                        event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0 && state != null && screen != null &&
                            handleKey(event.key, state, screen, viewModel, actions, stepKeys, barKeys, leave) {
                                if (ownEnd == null) {
                                    completionMainAction(lesson, state, ending, viewModel, exits)
                                } else {
                                    ownEnd.done.takeIf { state.completion?.status == CompletionStatus.Saved }
                                }
                            }
                    },
            // A lesson that isn't there has no name or options to show, only the way out; a host's own end
            // heads the screen with the lesson's name itself (main's `completionTitled`).
            title = { if (!missing && ownEnd == null) LessonTitle(lesson.title) },
            actions = {
                if (viewModel.hasUnsent) UnsavedAnswers()
                if (!missing) bookmark?.invoke()
                if (!missing) ScreenMenu(state, screen, viewModel, blockSkip, stepReport, soundsEnabled)
            },
            exitConfirmation =
                if (unsent) {
                    TaskExitConfirmation(
                        title = stringResource(R.string.player_leave_title),
                        description = stringResource(R.string.player_leave_description),
                        confirm = stringResource(R.string.task_leave),
                        cancel = stringResource(R.string.player_keep_writing),
                    )
                } else {
                    null
                },
            bottomBar =
                when {
                    state?.run is LessonRun.Refused -> {
                        lessonAccessBar((state.run as LessonRun.Refused).refusal, viewModel::retryStart, exits)
                    }

                    state == null || screen == null -> {
                        null
                    }

                    state.phase == LessonPhase.Completed && ownEnd != null -> {
                        { TaskActionBar { DoneAction(ownEnd, saving = state.completion?.status == CompletionStatus.Saving) } }
                    }

                    state.phase == LessonPhase.Completed -> {
                        { TaskActionBar { CompletionActions(lesson, state, ending, viewModel, exits) } }
                    }

                    screen.primary != null -> {
                        {
                            TaskActionBar {
                                ActionBar(
                                    state,
                                    screen,
                                    actions,
                                    barKeys,
                                    offersDontKnow(screen, state),
                                    language.prompt,
                                    primaryFocus,
                                    onBack = { viewModel.dispatch(LessonAction.GoBack) },
                                    ask = askButton,
                                )
                            }
                        }
                    }

                    else -> {
                        null
                    }
                },
            note = state?.takeIf { screen?.primary != null }?.let { lessonBarNote(screen?.step, it, actions) },
            barBand =
                shown?.let { verdict ->
                    {
                        LessonVerdict(
                            shown = verdict,
                            next = resultNext(state, verdict.step.id, verdict.result),
                            hyperdriveStreak = screen?.hyperdriveStreak,
                            language = lesson.language,
                            onExplain = if (explains) openExplain else null,
                            explainFocus = explainRow,
                        )
                    }
                },
            barTone = shown?.tone,
            barArrives = state?.reviewing == false,
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).onLessonInput(viewModel::act)) {
                if (state == null || screen == null) {
                    PageLoading()
                } else {
                    if (screen.showProgress) Segments(screen.segments, state)
                    val spread = spreadShows()
                    // The player's number keys pick a screen's options (`handleKey`), so its options show their keys.
                    CompositionLocalProvider(
                        LocalAnswerArrives provides !state.reviewing,
                        LocalPrimaryFocus provides primaryFocus,
                        LocalAskSimpler provides askSimpler?.let { asks -> AskSimpler(tutor.identity.look) { asks(spread) } },
                        LocalOptionKeys provides true,
                    ) {
                        Content(
                            state,
                            screen,
                            ending,
                            viewModel,
                            actions,
                            exits,
                            navigator,
                            ownEnd,
                            language,
                            buddy,
                            ceremony,
                            certificatesMoment,
                            finishedChapter,
                            offer,
                            help,
                            touches,
                            canvasWork,
                            boardMisses,
                            padding.calculateBottomPadding(),
                            onReportSaveFailure,
                        )
                    }
                }
            }
        }
    }

    if (explainOpen) {
        LessonExplainSheet(onDismiss = closeExplain) {
            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp)
                    .padding(bottom = 24.dp),
            ) {
                val explanations by viewModel.explanations.collectAsStateWithLifecycle()
                LessonExplain(
                    shown = shown,
                    boardMisses = boardMisses.value,
                    recap = { LessonRecapSection(state, screen) },
                    explainAnswer = {
                        ExplainAnswer(
                            explanation = explanations[shown.step.id],
                            onExplain = viewModel::explainAnswer,
                            onCreateAccount = { exits.open(AppRoute.Login) },
                            onSubscribe = { exits.open(AppRoute.Subscription) },
                        )
                    },
                )
            }
            // The bar's own buttons at Explain's foot, where the way back closes it, inside the sheet's own margins.
            Box(Modifier.padding(horizontal = 24.dp).padding(bottom = 8.dp)) {
                TaskActionBar {
                    ActionBar(
                        state,
                        screen,
                        actions,
                        remember { TaskBarKeys() },
                        dontKnow = false,
                        prompt = language.prompt,
                        primaryFocus = remember { FocusRequester() },
                        onBack = closeExplain,
                        backEnabled = true,
                        onPrimary = {
                            explaining = null
                            actions.runPrimary()
                        },
                        ask = askButton,
                    )
                }
            }
        }
    }

    LaunchedEffect(Unit) { focus.requestFocus() }
}

/** Main's `AnswerExplained` names: a step's kind and a verdict as the web spells them. */
private fun Enum<*>.mainName(): String = name.replaceFirstChar { it.lowercase() }

/** Explain over the lesson: the whole window's height on a phone, the page after the split on a spread. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LessonExplainSheet(
    onDismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    val title = stringResource(R.string.verdict_explain)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        modifier = Modifier.semantics { paneTitle = title },
        sheetState = rememberExpandedBottomSheetState(),
    ) {
        Column(Modifier.fillMaxHeight()) {
            SectionLabel(title, Modifier.padding(horizontal = 24.dp).padding(bottom = 16.dp))
            content()
        }
    }
}

private fun handleKey(
    key: Key,
    state: LessonPlayerState,
    screen: LessonScreen,
    viewModel: LessonPlayerViewModel,
    actions: StepActions,
    stepKeys: StepKeys,
    barKeys: TaskBarKeys,
    leave: () -> Unit,
    completionAction: () -> (() -> Unit)?,
): Boolean {
    val digit = key.pickIndex()

    return when {
        (key == Key.Enter || key == Key.NumPadEnter) && state.phase == LessonPhase.Completed -> {
            completionAction()?.invoke()
            true
        }

        key == Key.Enter || key == Key.NumPadEnter -> {
            if (!barKeys.press(TaskBarKey.Main)) actions.runPrimary()
            true
        }

        key == Key.P -> {
            barKeys.press(TaskBarKey.Sound)
        }

        key == Key.DirectionLeft && screen.canGoBack -> {
            viewModel.dispatch(LessonAction.GoBack)
            true
        }

        key == Key.DirectionRight && screen.canGoForward -> {
            viewModel.dispatch(LessonAction.Continue)
            true
        }

        key == Key.Escape -> {
            leave()
            true
        }

        digit != null && state.phase == LessonPhase.Playing -> {
            stepKeys.press(screen.step, digit, state, actions::select)
        }

        else -> {
            false
        }
    }
}

@Composable
private fun Segments(
    segments: List<TaskSegment>,
    state: LessonPlayerState,
) {
    if ((state.run as? LessonRun.Refused)?.refusal == LessonRefusal.NotFound) return
    val label = stringResource(R.string.player_progress)
    val done = segments.count { it != TaskSegment.Ahead && it != TaskSegment.Current }
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.fillMaxWidth().onPageSpan { span = it }) {
        // A refused run's gate keeps to the page before a fold, not a wide window's split, and the progress keeps over it.
        val fold = if (state.run is LessonRun.Refused) pageFold(maxWidth, span) else spreadFold(maxWidth, span)

        Box(
            (if (fold == null) Modifier.fillMaxWidth() else Modifier.width(fold.start))
                .wrapContentWidth(if (fold == null) Alignment.CenterHorizontally else Alignment.End)
                .taskColumn()
                .padding(bottom = 8.dp),
        ) {
            TaskSegments(segments, contentDescription = label, done = done)
        }
    }
}

private const val SWIPE_DISTANCE = 96f
private val STEP_PADDING = 16.dp
private val REVEAL_MARGIN = 16.dp

@Composable
private fun Content(
    state: LessonPlayerState,
    screen: LessonScreen,
    ending: LessonEnding,
    viewModel: LessonPlayerViewModel,
    actions: StepActions,
    exits: LessonPlayerExits,
    navigator: AppNavigator,
    ownEnd: LessonEndSlot?,
    language: LessonLanguage,
    buddy: LearnerSummaryBuddy?,
    ceremony: MomentCeremony?,
    certificatesMoment: CertificatesMoment?,
    finishedChapter: FinishedChapterSlot?,
    offer: (@Composable () -> Unit)?,
    help: (@Composable (simplerOnScreen: Boolean) -> Unit)?,
    touches: IntState,
    canvasWork: SaveableStateHolder,
    boardMisses: MutableState<(@Composable () -> Unit)?>,
    barHeight: Dp,
    onReportSaveFailure: () -> Unit,
) {
    val run = state.run

    when {
        run is LessonRun.Refused -> {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                LessonAccessScreen(run.refusal, onRetry = viewModel::retryStart)
            }
        }

        state.phase == LessonPhase.Completed -> {
            val result = state.completion?.result
            MomentAfterCeremony(result?.ceremonyMilestone(), ceremony, result?.awardedCertificates().orEmpty(), certificatesMoment) {
                if (ownEnd == null) {
                    LessonCompletionView(
                        state,
                        ending,
                        buddy,
                        finishedChapter,
                        onReportSaveFailure,
                        LevelCheck(
                            dismissed = viewModel.offerDismissed,
                            dismissing = viewModel.dismissingOffer,
                            failed = viewModel.offerFailed,
                            onOpen = navigator::open,
                            onDismiss = viewModel::dismissOffer,
                        ),
                    )
                } else {
                    ownEnd.body(state)
                }
            }
        }

        else -> {
            val step = screen.step ?: return
            // The one column and the screen's page across a fold share their scroll, so a reading place keeps as the book
            // opens or closes; the turn's page has its own.
            val scroll = rememberScrollState()
            val turnScroll = rememberScrollState()
            var span by remember { mutableStateOf<PageSpan?>(null) }

            // A new screen starts at its top; the same one recreated (the book folding, a rotation) stays where it was.
            var scrolledTo by rememberSaveable { mutableStateOf<String?>(null) }
            val screenKey = "${step.id}:${state.position}"
            // "From the lesson" sits in the one column or on the page before the fold, so the screens it's open on are kept
            // here, each for its round.
            var openRecaps by rememberSaveable { mutableStateOf(emptyList<String>()) }
            val round = "${step.id}:${state.round(step.id)}"
            val recap = @Composable {
                LessonRecap(state, screen, round in openRecaps) {
                    openRecaps =
                        if (it) openRecaps + round else openRecaps - round
                }
            }
            val work = rememberScreenWork(canvasWork, step.id, state.round(step.id), state.firstAttempts[step.id]?.round)

            LaunchedEffect(screenKey) {
                if (scrolledTo != screenKey) {
                    scroll.scrollTo(0)
                    turnScroll.scrollTo(0)
                    scrolledTo = screenKey
                }
            }
            PrefetchPictures(state)

            val layoutDirection = LocalLayoutDirection.current
            // A knowledge lesson's reading sits on paper; the message for a screen the app can't show isn't reading.
            val onPaper = !language.languages.isLanguageLesson && step.isReadStep && !step.isUnsupported

            CompositionLocalProvider(
                LocalStepChecked provides (state.phase == LessonPhase.Feedback),
                LocalScreenWork provides work,
                LocalBoardMisses provides boardMisses,
            ) {
                BoxWithConstraints(
                    Modifier
                        .fillMaxSize()
                        .then(if (onPaper) Modifier.dottedPaper() else Modifier)
                        .onPageSpan { span = it }
                        .pointerInput(screen.canGoBack, screen.canGoForward) {
                            var travelled = 0f
                            detectHorizontalDragGestures(
                                onDragStart = { travelled = 0f },
                                onHorizontalDrag = { _, amount -> travelled += amount },
                                onDragEnd = {
                                    val forward = if (layoutDirection == LayoutDirection.Rtl) travelled > 0 else travelled < 0
                                    if (abs(travelled) > SWIPE_DISTANCE * density) {
                                        if (forward && screen.canGoForward) viewModel.dispatch(LessonAction.Continue)
                                        if (!forward && screen.canGoBack) viewModel.dispatch(LessonAction.GoBack)
                                    }
                                },
                            )
                        },
                ) {
                    val fold = spreadFold(maxWidth, span)
                    // The turn's page is the whole column without a fold, so the work in it keeps when the book opens or closes.
                    val part = if (fold == null) StepPart.Whole else StepPart.Turn
                    val turnPageScroll = if (fold == null) scroll else turnScroll
                    // What reveals itself on the turn's page (a card's why) leaves no sliver of the question at its top, as main's.
                    val revealPage = remember(turnPageScroll) { RevealPage(turnPageScroll) }
                    AnswerAboveBar(
                        turnPageScroll,
                        barHeight,
                        arriving =
                            !state.reviewing && (state.phase == LessonPhase.Feedback || state.missedTry != null),
                    )

                    StepColumn(
                        Modifier
                            .fillMaxSize()
                            .then(if (fold == null) Modifier else Modifier.padding(start = fold.end).semantics { isTraversalGroup = true })
                            .revealPage(revealPage)
                            .verticalScroll(turnPageScroll)
                            .padding(vertical = STEP_PADDING),
                        align = if (fold == null) Alignment.CenterHorizontally else Alignment.Start,
                    ) {
                        Notice(state, screen, viewModel, part)
                        CompositionLocalProvider(
                            LocalRevealPage provides revealPage,
                            LocalStepViewHeight provides if (fold == null) maxHeight - STEP_PADDING * 2 else null,
                        ) {
                            work.Page(turn = true) { StepView(step, state, screen, actions, navigator, language, part) }
                        }
                        HeardWords(state, step)
                        // Beside a teaching screen's text, the buddy's help stays in view, so it never also pops up after a pause;
                        // a knowledge lesson's explanations have "I didn't get this" instead.
                        if (help != null && fold != null && step.teachesInText) {
                            help(step.content is StepContent.Explanation && !language.languages.isLanguageLesson)
                        } else if (offer != null && screen.quickCheck == null && language.languages.isLanguageLesson) {
                            StrugglePause(step, state.position, touches) { offer() }
                        }
                        if (fold == null) recap()
                        Spacer(Modifier.height(with(LocalDensity.current) { revealPage.extraRoom.toDp() }))
                    }

                    if (fold != null) {
                        StepColumn(
                            Modifier
                                .width(fold.start)
                                .fillMaxHeight()
                                .semantics { isTraversalGroup = true }
                                .verticalScroll(scroll)
                                .padding(vertical = STEP_PADDING),
                            align = Alignment.End,
                        ) {
                            Notice(state, screen, viewModel, StepPart.Screen)
                            work.Page(turn = false) { StepView(step, state, screen, actions, navigator, language, StepPart.Screen) }
                            recap()
                        }
                    }
                }
            }
        }
    }
}

private const val PICTURES_AHEAD = 2

/** The next screens' pictures load ahead, so they show at once when the learner gets there. */
@Composable
private fun PrefetchPictures(state: LessonPlayerState) {
    val pictures = LocalPrivatePictures.current ?: return
    val context = LocalContext.current
    val ahead =
        state.queue
            .drop(state.position + 1)
            .take(PICTURES_AHEAD)
            .mapNotNull { state.steps[it] }
            .flatMap { step -> listOfNotNull(step.image?.url) + step.optionPictures.values.map { it.url } }

    LaunchedEffect(ahead, pictures.session) {
        ahead.forEach { url -> pictures.images.loader.enqueue(pictures.images.request(context, url, pictures.session)) }
    }
}

@Composable
private fun Notice(
    state: LessonPlayerState,
    screen: LessonScreen,
    viewModel: LessonPlayerViewModel,
    part: StepPart,
) {
    val quickCheck = screen.quickCheck

    if (!part.showsScreen) return

    if (quickCheck != null) {
        Eyebrow(
            text = stringResource(R.string.player_quick_check, count(quickCheck.first + 1), count(quickCheck.second)),
            icon = R.drawable.ic_bolt,
        )
        return
    }

    if (screen.secondTry && state.phase == LessonPhase.Playing) {
        Eyebrow(text = stringResource(R.string.player_second_try), icon = R.drawable.ic_replay)
        return
    }

    val (icon, text) =
        when (state.notice) {
            null -> {
                return
            }

            LessonNotice.AnswerNotSaved -> {
                R.drawable.ic_cloud_off to R.string.player_notice_answer_not_saved
            }

            LessonNotice.PictureReady -> {
                R.drawable.ic_image to R.string.player_notice_picture_ready
            }

            LessonNotice.SkillSkipped -> {
                when (state.skillRestore?.skill) {
                    DaySkill.Writing -> R.drawable.ic_edit_off to R.string.player_notice_writing_skipped
                    is DaySkill.Speaking -> R.drawable.ic_mic_off to R.string.player_notice_speaking_skipped
                    null -> return
                }
            }
        }

    NoticeLine(icon, text) {
        if (state.notice == LessonNotice.SkillSkipped && state.phase == LessonPhase.Playing) {
            TextButton(onClick = viewModel::restoreSkill, edge = ButtonEdge.End) { Text(stringResource(R.string.player_turn_back_on)) }
        }
    }
}

@Composable
private fun NoticeLine(
    icon: Int,
    text: Int,
    trailing: @Composable () -> Unit = {},
) {
    Row(
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            text = stringResource(text),
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        trailing()
    }
}

/** What the learner said, under their spoken answer once it's checked: the verdict in the bar says the rest. */
@Composable
private fun HeardWords(
    state: LessonPlayerState,
    step: LessonStep,
) {
    val heard = state.results[step.id]?.heard?.takeIf { state.phase == LessonPhase.Feedback } ?: return
    val spoken = step.content as? StepContent.SpokenAnswer ?: return
    SpokenWords(heard, spoken.content.language)
}

/**
 * As the bar grows into a verdict that is [arriving], the page scrolls by as much, so the answer the learner just gave stays
 * above it.
 */
@Composable
private fun AnswerAboveBar(
    scroll: ScrollState,
    barHeight: Dp,
    arriving: Boolean,
) {
    val density = LocalDensity.current
    var last by remember { mutableStateOf(barHeight) }
    LaunchedEffect(barHeight) {
        val grown = barHeight - last
        last = barHeight
        if (arriving && grown > 0.dp) scroll.scrollBy(with(density) { grown.toPx() })
    }
}

/** A press, a scroll or a key is the learner still there, as main's struggle pause counts them. */
private suspend fun PointerInputScope.countTouches(touches: MutableIntState) {
    awaitPointerEventScope {
        while (true) {
            val type = awaitPointerEvent(PointerEventPass.Initial).type
            if (type == PointerEventType.Press || type == PointerEventType.Scroll) touches.intValue++
        }
    }
}

@Composable
private fun ActionBar(
    state: LessonPlayerState,
    screen: LessonScreen,
    actions: StepActions,
    barKeys: TaskBarKeys,
    dontKnow: Boolean,
    prompt: PromptAudio?,
    primaryFocus: FocusRequester,
    onBack: () -> Unit,
    backEnabled: Boolean = screen.canGoBack,
    onPrimary: () -> Unit = actions::runPrimary,
    ask: @Composable () -> Unit,
) {
    val primary = screen.primary ?: return

    // Drawn while it can't go back too, so the bar's buttons keep their places from screen to screen.
    val back: @Composable () -> Unit = {
        OutlinedIconButton(onClick = onBack, enabled = backEnabled) {
            Icon(painterResource(R.drawable.ic_chevron_left), contentDescription = stringResource(R.string.player_previous_screen))
        }
    }

    val step = screen.step
    val records = primary.label == PrimaryLabel.Check && !primary.busy && recordsInBar(step, state, actions)

    // Main's `BackWithSecondAction`: "I don't know yet", or Update on a screen the app can't show, beside the way back where
    // the bar has room, and otherwise on the line above at the bar's full width.
    val second: (@Composable (Modifier) -> Unit)? =
        when {
            dontKnow -> { modifier -> NotSureButton(onClick = { step?.let { actions.dontKnow(it.id) } }, modifier, dontKnowYet = true) }
            step?.isUnsupported == true -> { modifier -> UpdateAppButton(modifier) }
            else -> null
        }

    BoxWithConstraints {
        val beside = isRoomyBar(maxWidth)
        Column(verticalArrangement = Arrangement.spacedBy(BAR_GAP)) {
            if (second != null && !beside) second(Modifier.fillMaxWidth())
            // The bar's sound and Record take P and Enter from the frame while they show.
            CompositionLocalProvider(LocalTaskBarKeys provides barKeys) {
                TaskActions(back) { width ->
                    if (second != null && beside) second(Modifier)
                    if (step != null && prompt != null) PromptAudioBarButton(step, state, actions, prompt)
                    if (records && step != null) {
                        SpokenRecordAction(step, actions, width.focusRequester(primaryFocus))
                    } else {
                        Button(
                            busy = primary.busy,
                            onClick = onPrimary,
                            modifier = width.focusRequester(primaryFocus),
                            enabled = primary.enabled,
                        ) { Text(stringResource(primary.label.text())) }
                    }
                    ask()
                }
            }
        }
    }
}

private fun PrimaryLabel.text(): Int =
    when (this) {
        PrimaryLabel.Check -> R.string.player_action_check
        PrimaryLabel.Confirm -> R.string.player_action_confirm
        PrimaryLabel.Continue -> R.string.player_action_continue
        PrimaryLabel.Next -> R.string.player_action_next
        PrimaryLabel.NextStep -> R.string.player_action_next_step
        PrimaryLabel.SeeAnswer -> R.string.player_action_see_answer
        PrimaryLabel.SeeHowItWent -> R.string.player_action_see_how_it_went
        PrimaryLabel.Start -> R.string.player_action_start
        PrimaryLabel.TryAgain -> R.string.player_action_try_again
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun UnsavedAnswers() {
    val tooltip = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Below),
        tooltip = { RichTooltip { Text(stringResource(R.string.player_not_saved_description)) } },
        state = tooltip,
    ) {
        IconButton(
            onClick = { scope.launch { tooltip.show() } },
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        ) {
            Icon(
                painterResource(R.drawable.ic_cloud_off),
                contentDescription = stringResource(R.string.player_not_saved),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ScreenMenu(
    state: LessonPlayerState?,
    screen: LessonScreen?,
    viewModel: LessonPlayerViewModel,
    blockSkip: StudyBlockSkipAction,
    stepReport: FeedbackSheet?,
    soundsEnabled: Boolean?,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    var mapOpen by rememberSaveable { mutableStateOf(false) }
    val isDone = state?.phase == LessonPhase.Completed
    val map = state?.lessonMap

    if (screen?.step == null && !isDone) return

    val typed = screen?.step?.content as? StepContent.TypedAnswer
    val canSkipWriting = typed != null && state?.phase == LessonPhase.Playing && !isNumberAnswer(typed.content.acceptedAnswers)
    val canKnowThis = screen?.canKnowThis == true
    val showsMap = isDone && map != null
    val report = stepReport?.takeIf { screen?.step != null }
    val skip = blockSkip.skip
    val noun = blockSkip.noun

    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.player_screen_options))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(R.string.player_ai_note), style = MaterialTheme.typography.bodySmall) },
                onClick = {},
                enabled = false,
                leadingIcon = { Icon(painterResource(R.drawable.ic_auto_awesome), contentDescription = null) },
            )
            if (canSkipWriting || canKnowThis || showsMap || report != null || soundsEnabled != null) HorizontalDivider()
            if (canSkipWriting) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.player_cant_write_now)) },
                    onClick = {
                        open = false
                        viewModel.skipWriting()
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_edit_off), contentDescription = null) },
                )
            }
            if (canKnowThis) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.player_know_this)) },
                    onClick = {
                        open = false
                        viewModel.dispatch(LessonAction.KnowThis)
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_bolt), contentDescription = null) },
                )
            }
            if (showsMap) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.player_lesson_map)) },
                    onClick = {
                        open = false
                        mapOpen = true
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_lan), contentDescription = null) },
                )
            }
            report?.let { ReportProblemItem(it) { open = false } }
            soundsEnabled?.let { enabled ->
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.settings_preferences_sounds)) },
                    onClick = { viewModel.setSoundsEnabled(!enabled) },
                    modifier =
                        Modifier.semantics {
                            role = Role.Switch
                            toggleableState = ToggleableState(enabled)
                        },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null) },
                    trailingIcon = { Switch(checked = enabled, onCheckedChange = null) },
                )
            }
            if (skip != null && noun != null && !isDone) {
                HorizontalDivider()
                SkipStudyBlockItem(noun, enabled = !blockSkip.busy, onClick = {
                    open = false
                    skip()
                })
            }
        }
    }

    if (mapOpen && isDone && map != null) {
        LessonMapSheet(map, onDismiss = { mapOpen = false })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LessonMapSheet(
    map: StepContent.Map,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        LessonColumn(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            Text(stringResource(R.string.player_lesson_map), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            LessonMapView(map)
        }
    }
}

/** A lesson that ends its own way, as a quick explanation does: its end once the lesson saves, and Done. */
class LessonEndSlot(
    val body: @Composable (LessonPlayerState) -> Unit,
    val done: () -> Unit,
)

@Composable
private fun DoneAction(
    end: LessonEndSlot,
    saving: Boolean,
) {
    TaskActions { width ->
        Button(onClick = end.done, enabled = !saving, modifier = width) { Text(stringResource(R.string.player_done)) }
    }
}
