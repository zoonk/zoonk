package com.zoonk.android.feature.player

import androidx.activity.compose.LocalActivity
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.IntState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableIntState
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.SaveableStateHolder
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.activities.LocalCanvasQuestion
import com.zoonk.android.feature.activities.LocalToolBar
import com.zoonk.android.feature.activities.ToolBar
import com.zoonk.android.feature.activities.ToolButton
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.ToolVerdict
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.isHandsOn
import com.zoonk.android.feature.activities.missLine
import com.zoonk.android.feature.activities.play.playSet
import com.zoonk.android.feature.activities.rememberCanvasQuestion
import com.zoonk.android.feature.activities.saysMiss
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.disputeNote
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.player.drawing.DrawnPlayState
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.drawing.LocalDrawnPlay
import com.zoonk.android.feature.player.drawing.rememberDrawnPlay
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
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.drawnPlay
import com.zoonk.android.feature.player.engine.hasWordBank
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.engine.isMatchBoard
import com.zoonk.android.feature.player.engine.isNumberAnswer
import com.zoonk.android.feature.player.engine.isReadStep
import com.zoonk.android.feature.player.engine.lessonMap
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.language.PromptAudio
import com.zoonk.android.feature.player.language.PromptAudioBarButton
import com.zoonk.android.feature.player.language.PromptAudioEffect
import com.zoonk.android.feature.player.language.promptAudioUrl
import com.zoonk.android.feature.player.language.rememberLessonLanguage
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.BoardTaps
import com.zoonk.android.feature.player.steps.DrawnVerdict
import com.zoonk.android.feature.player.steps.EndingsVerdict
import com.zoonk.android.feature.player.steps.FillingColumn
import com.zoonk.android.feature.player.steps.LessonMapView
import com.zoonk.android.feature.player.steps.LocalAppliedFigures
import com.zoonk.android.feature.player.steps.LocalBoardMisses
import com.zoonk.android.feature.player.steps.LocalBoardTaps
import com.zoonk.android.feature.player.steps.LocalBuddyLook
import com.zoonk.android.feature.player.steps.LocalPrimaryFocus
import com.zoonk.android.feature.player.steps.LocalScreenArrival
import com.zoonk.android.feature.player.steps.LocalScreenWork
import com.zoonk.android.feature.player.steps.LocalStepMenuItem
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.LocalVisibleAnswer
import com.zoonk.android.feature.player.steps.SpokenRecordAction
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.StepKeys
import com.zoonk.android.feature.player.steps.StepMenuItem
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.player.steps.StepView
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.player.steps.drawsTurn
import com.zoonk.android.feature.player.steps.fillsPage
import com.zoonk.android.feature.player.steps.hasPassage
import com.zoonk.android.feature.player.steps.isUnsupported
import com.zoonk.android.feature.player.steps.lessonBarNote
import com.zoonk.android.feature.player.steps.offersDontKnow
import com.zoonk.android.feature.player.steps.recordsInBar
import com.zoonk.android.feature.player.steps.rememberBoardMisses
import com.zoonk.android.feature.player.steps.rememberScreenWork
import com.zoonk.android.feature.player.steps.standaloneCheck
import com.zoonk.android.feature.practice.rememberOffline
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.session.SkipStudyBlockItem
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.thread
import com.zoonk.android.feature.wait.WaitingGoalRead
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LocalAnswerArrives
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.LocalRevealPage
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.RevealPage
import com.zoonk.android.ui.components.TakeTaskBarKey
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.TooltipBox
import com.zoonk.android.ui.components.VerdictExplainSheet
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.revealPage
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.ReadingScript
import kotlinx.coroutines.launch
import kotlin.math.abs
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSketchValue as SketchContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSpeakValue as SpeakContent

/** Where the player leads: other features' routes, over the lesson or in its place. */
interface LessonPlayerExits {
    fun close()

    fun open(route: AppRoute)

    /** Closes the lesson and opens [route] where it was. */
    fun replace(route: AppRoute)
}

/**
 * A [LessonColumn] as tall as the view at least ([FillingColumn]). A page of a spread [align]s its
 * column toward the split, so on a very wide window the pages still meet there.
 */
@Composable
internal fun StepColumn(
    modifier: Modifier,
    spacing: Dp = COLUMN_SPACING,
    align: Alignment.Horizontal = Alignment.CenterHorizontally,
    content: @Composable () -> Unit,
) {
    FillingColumn(modifier.wrapContentWidth(align).taskColumn(), spacing, content)
}

@Composable
fun LessonPlayer(
    lesson: PlayableLesson,
    state: LessonPlayerState?,
    ending: LessonEnding,
    viewModel: LessonPlayerViewModel,
    exits: LessonPlayerExits,
    navigator: AppNavigator,
    tutor: LessonTutor,
    endSlot: LessonEndSlot? = null,
    /** The learner's goal this lesson was tried from, whose lesson 1 its end offers. */
    waitingGoal: WaitingGoalRead? = null,
    buddy: LearnerSummaryBuddy? = null,
    freeLessons: FreeLessons? = null,
    onReportSaveFailure: () -> Unit = {},
    bookmark: (@Composable () -> Unit)? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    stepReport: FeedbackSheet? = null,
    soundsEnabled: Boolean? = null,
) {
    val screen = remember(state) { state?.screen() }
    // Shown only where the lesson's language is read in Latin letters too, as Serbian is.
    val latinLetters =
        lesson.scriptChoices
            .takeIf { choices -> choices.any { it.code == ReadingScript.LATN } }
            ?.let { (viewModel.scriptAsked ?: lesson.readingScript) == ReadingScript.LATN }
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
    rememberOffline {
        viewModel.resendUnsaved()
        viewModel.retryFailedFinish()
    }
    LifecycleStartEffect(viewModel) {
        viewModel.resume()
        viewModel.resendUnsaved()
        viewModel.retryFailedFinish()
        onStopOrDispose { if (activity?.isChangingConfigurations != true) viewModel.leave() }
    }
    var reviewed by remember(lesson.id) { mutableStateOf(false) }
    val deferred = remember(lesson.id) { lesson.deferredPractice }?.takeUnless { reviewed }
    val exercise = if (deferred == null) screen?.step else lesson.steps.find { it.id == deferred.stepId }
    val sketch = (exercise?.content as? StepContent.Activity)?.content as? SketchContent
    val spoken = (exercise?.content as? StepContent.Activity)?.content as? SpeakContent
    val playing = remember(exercise) { exercise?.playSet }
    val stepKeys = remember(viewModel) { StepKeys() }
    val drawnPlay =
        rememberUpdatedState(
            rememberDrawnPlay(shownStep, state) { id, work -> viewModel.dispatch(LessonAction.DrawnWorked(id, work)) },
        )
    val actions =
        remember(viewModel) {
            object : StepActions {
                override fun engage() = viewModel.act()

                override fun hint(stepId: String) = viewModel.dispatch(LessonAction.PracticeHint(stepId))

                override fun editPractice(
                    stepId: String,
                    key: String,
                    value: String,
                ) = viewModel.dispatch(LessonAction.PracticeEdit(stepId, key, value))

                override suspend fun uploadSketch(
                    file: com.zoonk.android.feature.onboarding.PickedFile,
                    stepId: String,
                ) = viewModel.uploadSketch(file, stepId)

                override fun deferPractice(stepId: String) = viewModel.deferPractice(stepId)

                override fun replay() = viewModel.dispatch(LessonAction.TryAgain)

                override fun select(answer: LessonAnswer?) {
                    engage()
                    viewModel.select(answer)
                }

                override fun restoreAnswer(answer: LessonAnswer) = viewModel.restoreAnswer(answer)

                override fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = stepKeys.takePicks(pick)

                override fun takeNumberKeys(keys: ((Int) -> Boolean)?) = stepKeys.takeNumbers(keys)

                override fun check() = viewModel.check()

                override fun runPrimary() {
                    val screen = viewModel.state.value?.screen() ?: return
                    val primary = screen.primary?.takeIf { it.enabled } ?: return

                    when {
                        primary.words != null -> drawnPlay.value?.press()
                        primary.turn != null -> select(LessonAnswer.Activity(requireNotNull(primary.turn).answer))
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
    val primaryFocus = remember { FocusRequester() }
    val barKeys = remember { TaskBarKeys() }
    val toolBar = remember { ToolBar() }
    val toolScreen = state?.let { it.currentStep?.id to it.bridge }
    val shownScript by viewModel.shownScript.collectAsStateWithLifecycle()
    // What the learner entered on a screen was in the letters it showed, so another alphabet starts each screen clean.
    val canvasWork = key(shownScript) { rememberSaveableStateHolder() }
    val stepId = exercise?.id
    val context =
        remember(state, screen, deferred) {
            when {
                deferred != null && exercise != null -> {
                    val number = lesson.steps.indexOfFirst { it.id == exercise.id } + 1
                    exercise.practiceTutorContext(lesson.id, number)
                }

                state != null && screen != null && screen.step?.isUnsupported != true -> {
                    state.tutorContext(screen)
                }

                else -> {
                    null
                }
            }
        }
    val stepMenuItem = remember(stepId) { mutableStateOf<StepMenuItem?>(null) }
    var asking by rememberSaveable(stepId) { mutableStateOf(false) }
    var pending by remember(stepId) { mutableStateOf<TutorSuggestion?>(null) }
    var closedOffers by rememberSaveable { mutableStateOf(emptyList<String>()) }
    val closeOffer = { if (stepId != null) closedOffers = closedOffers + stepId }
    val simpler = tutor.suggestions.firstOrNull { it.id == SIMPLER_SUGGESTION }
    val nudge = simpler?.takeIf { deferred == null && screen?.struggleOffer != null && stepId !in closedOffers }
    val ask = { suggestion: TutorSuggestion? ->
        pending = suggestion.takeIf { tutor.canAsk }
        asking = true
        closeOffer()
    }
    val touches = remember { mutableIntStateOf(0) }
    val offer: (@Composable () -> Unit)? =
        if (simpler == null || stepId in closedOffers) {
            null
        } else {
            { AskBuddyOffer(tutor.identity, onAsk = { ask(simpler) }, onDismiss = closeOffer) }
        }
    val beside = spoken == null && tutor.canAsk && shownStep?.teachesInText == true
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
    val visibleAnswer = remember(screenKey, shown != null) { mutableStateOf<String?>(null) }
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
        if (context != null && !(beside && spreadShows())) {
            TutorAskButton(context.scope, tutor.identity, nudged = nudge != null) {
                ask(nudge)
            }
        }
    }

    val told = state?.takeIf { it.phase == LessonPhase.Completed && it.run !is LessonRun.Refused }
    val result = told?.completion?.takeIf { it.status == CompletionStatus.Saved }?.result
    if (told != null && result != null) {
        val unsaved: @Composable RowScope.() -> Unit = {
            if (viewModel.hasUnsent) UnsavedAnswers()
        }
        if (ownEnd ==
            null
        ) {
            LessonStory(lesson, told, result, ending, viewModel, exits, navigator, unsaved, (waitingGoal as? WaitingGoalRead.Shown)?.goal)
        } else {
            OwnEndStory(lesson, told, result, ownEnd, exits)
        }
        return
    }

    // A screen with nothing for the learner's page, and no buddy's help beside its text, stays one centered column.
    val standalone = shownStep?.standaloneCheck == true && !hasRecap && !beside
    val turnShows = screen?.step?.let { it.drawsTurn || beside } != false
    val fillsPage =
        screen?.step?.let { step -> step.fillsPage || lesson.appliedFigures.any { it.stepId.toString() == step.id } } == true
    // Ask or Explain takes the second page beside a screen that doesn't split, which keeps whole on the first.
    // A practice said, sketched again or played draws its own page.
    val ownPage = spoken != null || deferred != null || playing != null
    val keepsWhole = !fillsPage && !ownPage && (asking || explainOpen)
    SpreadScreen(
        result = state?.phase == LessonPhase.Completed && state.run !is LessonRun.Refused,
        spreads = state?.run !is LessonRun.Refused && (turnShows || keepsWhole) && playing == null,
        singlePage = standalone && !keepsWhole,
        hasPassage = screen?.step?.hasPassage == true,
        fillsPage = fillsPage || keepsWhole,
    ) {
        val docked = beside && spreadShows() && !keepsWhole
        val help: (@Composable () -> Unit)? =
            if (docked && context != null) {
                {
                    key(context.scope.thread) {
                        tutor.conversation(context, tutor.suggestions, pending, { pending = null }, null)
                    }
                }
            } else {
                null
            }
        if (asking && !docked && context != null) {
            tutor.conversation(context, tutor.suggestions, pending, { pending = null }) { asking = false }
        }
        if (state != null && state.run !is LessonRun.Refused && deferred != null && sketch != null) {
            key(exercise.id, deferred.runId) {
                ReopenSketch(
                    lesson,
                    state.steps[exercise.id] ?: exercise,
                    sketch.value,
                    {
                        answer,
                        attempt,
                        helped,
                        retry,
                        ->
                        viewModel.submitPractice(exercise.id, null, deferred.runId, null, helped, answer, attempt, retry)
                    },
                    { viewModel.uploadSketch(it, exercise.id, deferred.runId) },
                    exits::close,
                    askButton,
                ) { reviewed = true }
            }
            return@SpreadScreen
        }
        if (state != null && state.run !is LessonRun.Refused && spoken != null) {
            key(exercise.id, deferred?.runId, state.original != null) {
                SpeakPractice(
                    lesson,
                    state,
                    exercise,
                    spoken.value,
                    viewModel.practiceTakes[exercise.id],
                    viewModel::dispatch,
                    speakPracticeModel(exercise.id, deferred?.runId, retried = state.original != null) { action, take, helped ->
                        viewModel.submitPractice(exercise.id, action, deferred?.runId, take, helped)
                    },
                    exits::close,
                    deferred?.runId,
                    backEnabled = screen?.canGoBack == true,
                    ask = askButton,
                    progress = if (deferred == null && screen != null) ({ Segments(screen.segments, state) }) else null,
                    menu = { item ->
                        if (viewModel.hasUnsent) UnsavedAnswers()
                        if (deferred == null) {
                            bookmark?.invoke()
                            ScreenMenu(state, screen, viewModel, blockSkip, stepReport, soundsEnabled, latinLetters, item)
                        }
                    },
                ) { reviewed = true }
            }
            return@SpreadScreen
        }
        if (state != null && screen != null && exercise != null && playing != null && state.run !is LessonRun.Refused) {
            key(exercise.id) {
                PlayPractice(lesson, state, screen, exercise, playing, viewModel, exits::close, askButton) { items ->
                    if (viewModel.hasUnsent) UnsavedAnswers()
                    bookmark?.invoke()
                    ScreenMenu(state, screen, viewModel, blockSkip, stepReport, soundsEnabled, latinLetters, items, isGenerated = false)
                }
            }
            return@SpreadScreen
        }
        val tried = state?.let { triedResult(it, toolBar) }
        val feedback =
            if (sketch != null && state?.phase == LessonPhase.Feedback && shownStep != null) {
                val reading = state.results[shownStep.id]?.readings as? com.zoonk.api.models.ActivityReadings.SketchReadingsValue
                sketchFeedback(sketch.value, reading?.value?.assessment)
            } else {
                null
            }
        TaskScaffold(
            onClose = exits::close,
            modifier =
                Modifier
                    .pointerInput(Unit) { countTouches(touches) }
                    .onPreviewKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown) touches.intValue++
                        false
                    }.screenKeys { event ->
                        state != null && screen != null &&
                            handleKey(event.key, state, screen, viewModel, actions, stepKeys, barKeys, leave) {
                                completionMainAction(state, viewModel)
                            }
                    },
            // A lesson that isn't there has no name or options to show, only the way out; a host's own end
            // heads the screen with the lesson's name itself (main's `completionTitled`).
            title = { if (!missing && ownEnd == null) LessonTitle(lesson.title) },
            reserveActions = true,
            actions = {
                if (viewModel.hasUnsent) UnsavedAnswers()
                if (!missing) bookmark?.invoke()
                if (!missing) ScreenMenu(state, screen, viewModel, blockSkip, stepReport, soundsEnabled, latinLetters, stepMenuItem.value)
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
                        { TaskActionBar { SavingDone() } }
                    }

                    state.phase == LessonPhase.Completed -> {
                        { TaskActionBar { CompletionActions(state, viewModel) } }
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
                                    drawnPlay = drawnPlay.value,
                                    toolBar = toolBar,
                                    waitsForTool = screen.step?.hasTool == true && toolBar.screen != toolScreen,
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
            note =
                state?.takeIf { screen?.primary != null }?.let { lessonBarNote(screen?.step, it, actions) }
                    ?: disputeNote(shown?.let { viewModel.disputeFor(it.step.id) }),
            barBand =
                feedback?.band(askButton, actions::runPrimary) ?: drawnBand(drawnPlay.value, shown) ?: toolBand(tried)
                    ?: shown?.let { verdict ->
                        {
                            val prompt = language.prompt
                            val exercise = verdict.step.content as? StepContent.Language
                            LessonVerdict(
                                shown = verdict,
                                listenAgain =
                                    verdict.fixing && prompt != null && prompt.state !is SpeechState.Failed &&
                                        exercise != null && promptAudioUrl(exercise, viewModel.cantListen) != null,
                                visibleAnswer = visibleAnswer.value,
                                next = resultNext(state, verdict.step.id, verdict.result),
                                hyperdriveStreak = screen?.hyperdriveStreak,
                                language = lesson.language,
                                onExplain = if (explains) openExplain else null,
                                explainFocus = explainRow,
                                dispute = viewModel.disputeFor(verdict.step.id),
                                onDispute = viewModel::disputeTake,
                                onSendRecording = viewModel::sendTakeRecording,
                            )
                        }
                    },
            barTone =
                feedback?.verdict?.tone ?: drawnPlay.value
                    ?.play
                    ?.result
                    ?.tone ?: tried?.tone ?: shown?.let { if (it.step.isDrawnBoard) FeedbackTone.Right else it.tone },
            barArrives = state?.reviewing == false && drawnPlay.value?.play?.turn != 0,
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).onLessonInput(viewModel::act)) {
                if (state == null || screen == null) {
                    PageLoading()
                } else {
                    if (screen.showProgress) Segments(screen.segments, state)
                    // The player's number keys pick a screen's options (`handleKey`), so its options show their keys.
                    val deferred =
                        remember(screen.step?.id) {
                            lesson.pendingChangeId?.takeUnless { lesson.appliedFigures.any { it.stepId.toString() == screen.step?.id } }
                        }
                    LaunchedEffect(lesson.pendingChangeId, screen.step?.id) {
                        if (lesson.pendingChangeId != null) viewModel.followDrawings()
                    }
                    CompositionLocalProvider(
                        LocalAppliedFigures provides lesson.appliedFigures.filterNot { it.changeId == deferred },
                        LocalAnswerArrives provides !state.reviewing,
                        LocalPrimaryFocus provides primaryFocus,
                        LocalBuddyLook provides tutor.identity.look,
                        LocalDrawnPlay provides drawnPlay.value,
                        LocalToolBar provides toolBar,
                        LocalOptionKeys provides true,
                        LocalStepMenuItem provides stepMenuItem,
                        LocalVisibleAnswer provides visibleAnswer,
                    ) {
                        SideEffect { toolBar.screen = toolScreen }
                        Content(
                            state,
                            screen,
                            viewModel,
                            actions,
                            navigator,
                            ownEnd,
                            language,
                            buddy,
                            freeLessons,
                            offer,
                            help,
                            keepsWhole,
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

        if (explainOpen) {
            VerdictExplainSheet(
                onDismiss = closeExplain,
                actions = {
                    ActionBar(
                        state,
                        screen,
                        actions,
                        barKeys = null,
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
                },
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
                    targetLanguage = language.languages.target,
                )
            }
        }
    }
}

/** Main's `AnswerExplained` names: a step's kind and a verdict as the web spells them. */
private fun Enum<*>.mainName(): String = name.replaceFirstChar { it.lowercase() }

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
internal fun Segments(
    segments: List<TaskSegment>,
    state: LessonPlayerState,
) {
    if ((state.run as? LessonRun.Refused)?.refusal == LessonRefusal.NotFound) return
    val label = stringResource(R.string.player_progress)
    val done = segments.count { it != TaskSegment.Ahead && it != TaskSegment.Current && it != TaskSegment.Returns }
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

@Composable
private fun Content(
    state: LessonPlayerState,
    screen: LessonScreen,
    viewModel: LessonPlayerViewModel,
    actions: StepActions,
    navigator: AppNavigator,
    ownEnd: LessonEndSlot?,
    language: LessonLanguage,
    buddy: LearnerSummaryBuddy?,
    freeLessons: FreeLessons?,
    offer: (@Composable () -> Unit)?,
    help: (@Composable () -> Unit)?,
    keepsWhole: Boolean,
    touches: IntState,
    canvasWork: SaveableStateHolder,
    boardMisses: MutableState<(@Composable () -> Unit)?>,
    barHeight: Dp,
    onReportSaveFailure: () -> Unit,
) {
    val run = state.run

    when {
        run is LessonRun.Refused -> {
            Column(Modifier.fillMaxSize().verticalScroll(rememberBarScrollState())) {
                LessonAccessScreen(run.refusal, onRetry = viewModel::retryStart, buddy, freeLessons)
            }
        }

        state.phase == LessonPhase.Completed -> {
            if (ownEnd == null) LessonCompletionView(state, onReportSaveFailure) else ownEnd.body(state)
        }

        else -> {
            val step = screen.step ?: return
            // The one column and the screen's page across a fold share their scroll, so a reading place keeps as the book
            // opens or closes; the turn's page has its own.
            val scroll = rememberScrollState()
            val turnScroll = rememberScrollState()
            TrackBarEdge(scroll)
            TrackBarEdge(turnScroll)
            var span by remember { mutableStateOf<PageSpan?>(null) }

            // A new screen starts at its top; the same one recreated (the book folding, a rotation) stays where it was.
            var scrolledTo by rememberSaveable { mutableStateOf<String?>(null) }
            val screenKey = "${step.id}:${state.position}:${state.bridge}:${step.practice != null && state.phase == LessonPhase.Feedback}"
            // A screen arrives when Continue moves the lesson on to one not answered yet; a reopened lesson, Back or a
            // recreation shows it still.
            var furthest by rememberSaveable { mutableIntStateOf(state.position) }
            val arrived = remember(screenKey) { state.enteredByContinue && state.position > furthest && !state.reviewing }
            SideEffect { furthest = maxOf(furthest, state.position) }
            // "From the lesson" sits in the one column or on the page before the fold, so the screens it's open on are kept
            // here, each for its round.
            var openRecaps by rememberSaveable { mutableStateOf(emptyList<String>()) }
            val round = "${step.id}:${state.round(step.id)}"
            // A drawn board's question is on the page before the fold and its endings on the other, so what was tapped is kept here too.
            var boardTaps by rememberSaveable { mutableStateOf(emptyMap<String, List<String>>()) }
            val taps = BoardTaps(boardTaps[round].orEmpty()) { boardTaps = boardTaps + (round to it) }
            val recap = @Composable {
                LessonRecap(state, screen, round in openRecaps) {
                    openRecaps =
                        if (it) openRecaps + round else openRecaps - round
                }
            }
            val work =
                rememberScreenWork(
                    canvasWork,
                    step.id,
                    state.round(step.id),
                    state.original?.round(step.id) ?: state.firstAttempts[step.id]?.round,
                )
            val canvasQuestion = rememberCanvasQuestion(work)

            LaunchedEffect(screenKey) {
                if (scrolledTo != screenKey) {
                    scroll.scrollTo(0)
                    turnScroll.scrollTo(0)
                    scrolledTo = screenKey
                }
            }
            PrefetchPictures(state)

            val layoutDirection = LocalLayoutDirection.current
            val paging =
                Modifier.pointerInput(screen.canGoBack, screen.canGoForward) {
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
                }
            // A knowledge lesson's reading sits on paper; the message for a screen the app can't show isn't reading, nor is a try.
            val onPaper =
                !language.languages.isLanguageLesson && step.isReadStep && !step.isUnsupported && step.drawnPlay !is DrawnScreen.Try

            CompositionLocalProvider(
                LocalScreenWork provides work,
                LocalBoardMisses provides boardMisses,
                LocalBoardTaps provides taps,
                LocalCanvasQuestion provides canvasQuestion,
                LocalScreenArrival provides arrived,
            ) {
                BoxWithConstraints(
                    Modifier
                        .fillMaxSize()
                        .then(if (onPaper) Modifier.dottedPaper() else Modifier)
                        .onPageSpan { span = it }
                        .then(if (help == null) paging else Modifier),
                ) {
                    val fold = spreadFold(maxWidth, span)
                    // The turn's page is the whole column without a fold, so the work in it keeps when the book opens or closes.
                    val reading = fold != null && (help != null || keepsWhole)
                    val part = if (fold == null || reading) StepPart.Whole else StepPart.Turn
                    val turnPageScroll = if (fold == null || reading) scroll else turnScroll
                    // What reveals itself on the turn's page (a card's why) leaves no sliver of the question at its top, as main's.
                    val revealPage = remember(turnPageScroll) { RevealPage(turnPageScroll) }
                    val checkedBoard =
                        state.phase == LessonPhase.Feedback && !step.isDrawnBoard &&
                            (step.isMatchBoard || (step.content as? StepContent.Activity)?.content is CategorizeContent)
                    LaunchedEffect(checkedBoard) {
                        if (checkedBoard && !state.reviewing) turnPageScroll.scrollTo(0)
                    }
                    // A Solution the learner asked for isn't an answer at the board's foot, so its band covers what it covers.
                    val revealed = (state.answers[step.id] as? LessonAnswer.Activity)?.answer.isRevealed
                    AnswerAboveBar(
                        turnPageScroll,
                        barHeight,
                        arriving =
                            !state.reviewing && !checkedBoard && !revealed &&
                                (state.phase == LessonPhase.Feedback || state.missedTry != null || LocalToolBar.current?.result != null) &&
                                !state.shownStep(step, actions.cantTalk, actions.cantListen).hasWordBank,
                    )

                    StepColumn(
                        Modifier
                            .then(
                                when {
                                    fold == null -> Modifier.fillMaxSize()
                                    reading -> Modifier.width(fold.start).fillMaxHeight().semantics { isTraversalGroup = true }
                                    else -> Modifier.fillMaxSize().padding(start = fold.end).semantics { isTraversalGroup = true }
                                },
                            ).then(if (help != null) paging else Modifier)
                            .revealPage(revealPage)
                            .verticalScroll(turnPageScroll)
                            .focusOnShow(screenKey)
                            .padding(vertical = STEP_PADDING),
                        spacing =
                            if (step.practice != null && !state.bridge &&
                                state.phase == LessonPhase.Playing
                            ) {
                                4.dp
                            } else {
                                COLUMN_SPACING
                            },
                        align =
                            when {
                                fold == null -> Alignment.CenterHorizontally
                                reading -> Alignment.End
                                else -> Alignment.Start
                            },
                    ) {
                        Notice(state, screen, viewModel, part)
                        CompositionLocalProvider(
                            LocalRevealPage provides revealPage,
                            LocalStepViewHeight provides if (fold == null) maxHeight - STEP_PADDING * 2 else null,
                        ) {
                            work.Page(turn = true) { StepView(step, state, screen, actions, navigator, language, part) }
                        }
                        HeardWords(state, step, viewModel.disputeFor(step.id)?.localTake)
                        if (!reading && offer != null && screen.quickCheck == null && language.languages.isLanguageLesson) {
                            StrugglePause(step, state.position, touches) { offer() }
                        }
                        if (part.showsScreen) recap()
                        Spacer(Modifier.height(with(LocalDensity.current) { revealPage.extraRoom.toDp() }))
                    }

                    if (fold != null && help != null) {
                        Box(Modifier.fillMaxSize().padding(start = fold.end).semantics { isTraversalGroup = true }) { help() }
                    } else if (fold != null && !keepsWhole) {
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

    if (state.currentStep?.id in viewModel.refusedSteps && state.notice == null) {
        val message =
            listOf(
                stringResource(R.string.mock_answer_not_saved),
                stringResource(R.string.player_comes_back_at_end),
            ).joinToString(" ")
        NoticeLine(R.drawable.ic_cloud_off, message)
        return
    }

    if (quickCheck != null) {
        Eyebrow(
            text = stringResource(R.string.player_quick_check, count(quickCheck.first + 1), count(quickCheck.second)),
            icon = R.drawable.ic_bolt,
        )
        return
    }

    if (screen.secondTry && state.phase == LessonPhase.Playing) {
        Eyebrow(text = stringResource(R.string.player_again), icon = R.drawable.ic_replay)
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

    NoticeLine(icon, stringResource(text)) {
        if (state.notice == LessonNotice.SkillSkipped && state.phase == LessonPhase.Playing) {
            TextButton(onClick = viewModel::restoreSkill, edge = ButtonEdge.End) { Text(stringResource(R.string.player_turn_back_on)) }
        }
    }
}

@Composable
private fun NoticeLine(
    icon: Int,
    text: String,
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
            text = text,
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        trailing()
    }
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
internal fun LessonStepActions(
    onBack: () -> Unit,
    backEnabled: Boolean,
    ask: @Composable () -> Unit,
    content: @Composable (Modifier) -> Unit,
) {
    // Drawn while it can't go back too, so the bar's buttons keep their places from screen to screen.
    val back: @Composable () -> Unit = {
        OutlinedIconButton(onClick = onBack, enabled = backEnabled) {
            Icon(painterResource(R.drawable.ic_chevron_left), contentDescription = stringResource(R.string.player_previous_screen))
        }
    }

    TaskActions(back, ask = ask, content = content)
}

@Composable
private fun ActionBar(
    state: LessonPlayerState,
    screen: LessonScreen,
    actions: StepActions,
    barKeys: TaskBarKeys?,
    dontKnow: Boolean,
    prompt: PromptAudio?,
    primaryFocus: FocusRequester,
    onBack: () -> Unit,
    drawnPlay: DrawnPlayState? = null,
    toolBar: ToolBar? = null,
    waitsForTool: Boolean = false,
    backEnabled: Boolean = screen.canGoBack,
    onPrimary: () -> Unit = actions::runPrimary,
    ask: @Composable () -> Unit,
) {
    val primary = screen.primary ?: return

    val step = screen.step
    val records = primary.label == PrimaryLabel.Check && !primary.busy && recordsInBar(step, state, actions)

    // The bar's sound and Record take P and Enter from the frame while they show.
    CompositionLocalProvider(LocalTaskBarKeys provides barKeys) {
        LessonStepActions(onBack, backEnabled, ask) { width ->
            if (step?.triesAgain == true && state.phase == LessonPhase.Feedback) {
                OutlinedButton(onClick = actions::replay) { Text(stringResource(R.string.player_action_try_again)) }
            } else if ((step?.content as? StepContent.Activity)?.frame?.template == "sketch" && !state.bridge && !state.notebook) {
                val chosen = (state.answers[step.id] as? com.zoonk.android.feature.player.model.LessonAnswer.Activity)?.answer
                SketchPhotoButton(chosen, state.phase == LessonPhase.Playing, { actions.uploadSketch(it, step.id) }) { answer ->
                    actions.select(
                        answer?.let {
                            com.zoonk.android.feature.player.model.LessonAnswer
                                .Activity(it)
                        },
                    )
                }
                OutlinedButton(enabled = state.phase == LessonPhase.Playing, onClick = {
                    actions.deferPractice(step.id)
                }) { Text(stringResource(R.string.player_not_now_action)) }
            } else if (dontKnow) {
                NotSureButton(onClick = { step?.let { actions.dontKnow(it.id) } }, dontKnowYet = true)
            }
            if (step != null && prompt != null) PromptAudioBarButton(step, state, actions, prompt)
            val tool = toolBar?.takeIf { state.phase == LessonPhase.Playing }
            tool?.side?.invoke()
            val action = tool?.action
            if (action != null) {
                TakeTaskBarKey(TaskBarKey.Main, { if (action.enabled && !action.busy) action.press() })
                ToolButton(action, width.focusMoveTarget(primaryFocus), trailingIcon = if (barKeys != null) enterHint() else null)
            } else if (records && step != null) {
                SpokenRecordAction(step, actions, width.focusMoveTarget(primaryFocus))
            } else {
                Button(
                    busy = primary.busy,
                    onClick = { if (!waitsForTool) onPrimary() },
                    modifier = width.focusMoveTarget(primaryFocus).pointedAt(drawnPlay?.points ?: 0),
                    enabled = waitsForTool || (primary.enabled && (primary.words == null || drawnPlay?.play?.isBusy != true)),
                    leadingIcon = if (primary.words == null) null else ({ ButtonIcon(R.drawable.ic_play_arrow) }),
                    trailingIcon = if (barKeys != null && primary.words == null && !waitsForTool) enterHint() else null,
                ) {
                    Text(
                        primary.words ?: stringResource(primary.turn?.label ?: primary.label.actionLabel()),
                        // The tool's own words come a frame later, so the lesson's never flash in their place.
                        Modifier.alpha(if (waitsForTool) 0f else 1f),
                    )
                }
            }
        }
    }
}

/** An answer with no right or wrong, or one graded on a tool nobody tries on, can be done again; a try on the others already was. */
private val LessonStep.triesAgain: Boolean
    get() = practice != null && (content as? StepContent.Activity)?.let { !it.frame.isHandsOn || it.frame.template in DONE_AGAIN } == true

private val LessonStep.hasTool: Boolean get() = (content as? StepContent.Activity)?.frame?.isHandsOn == true

private val DONE_AGAIN = setOf("shortWriting", "sketch", "speak")

/** What a tool says its try did, or the wrong option's reason or the last hint where it says nothing itself. */
private fun triedResult(
    state: LessonPlayerState,
    toolBar: ToolBar,
): ToolResult? {
    toolBar.result?.let { return it }
    if (state.phase != LessonPhase.Playing) return null
    val step = state.currentStep?.takeIf { state.missedTry != null } ?: return null
    val task = step.content as? StepContent.Activity ?: return null
    if (!task.frame.isHandsOn || task.saysMiss) return null
    return ToolResult(line = step.missLine(state.answers[step.id])?.let(::AnnotatedString))
}

private fun toolBand(result: ToolResult?): (@Composable () -> Unit)? = result?.let { { ToolVerdict(it) } }

/** What a drawn screen says in the bar, in place of an answer's verdict; null on any other. */
private fun drawnBand(
    play: DrawnPlayState?,
    shown: ShownVerdict?,
): (@Composable () -> Unit)? {
    val result = play?.play?.result
    if (result != null) return { DrawnVerdict(result, play) }
    return shown?.takeIf { it.step.isDrawnBoard }?.let { { EndingsVerdict(it.result) } }
}

/** Moves once each time the learner touches the drawing where this button is what does something. */
@Composable
private fun Modifier.pointedAt(times: Int): Modifier {
    val scale = remember { Animatable(1f) }
    LaunchedEffect(times) {
        if (times == 0) return@LaunchedEffect
        scale.animateTo(POINTED, tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut))
        scale.animateTo(1f, tween(ZoonkMotion.BEAT_MILLIS, easing = ZoonkMotion.EaseOut))
    }
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

private const val POINTED = 1.035f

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
    latinLetters: Boolean?,
    stepMenuItem: StepMenuItem?,
    /** False where no AI wrote the screen, as an instrument's set. */
    isGenerated: Boolean = true,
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
    val scriptSwitch = latinLetters?.takeIf { !isDone }

    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.player_screen_options))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (isGenerated) AiNote()
            val hasItems =
                stepMenuItem != null || canSkipWriting || canKnowThis || showsMap || report != null || soundsEnabled != null ||
                    scriptSwitch != null
            if (isGenerated && hasItems) {
                HorizontalDivider()
            }
            stepMenuItem?.invoke { open = false }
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
                    enabled = !viewModel.savingSounds,
                    modifier =
                        Modifier.semantics {
                            role = Role.Switch
                            toggleableState = ToggleableState(enabled)
                        },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null) },
                    trailingIcon = { Switch(checked = enabled, onCheckedChange = null, enabled = !viewModel.savingSounds) },
                )
            }
            scriptSwitch?.let { latin ->
                // An answer being checked comes back in the letters it was sent in, so the switch waits for it too.
                val saving = viewModel.scriptAsked != null || state?.phase == LessonPhase.Checking
                // The lesson comes back in the other letters behind the menu, so it closes to show them.
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.player_latin_letters)) },
                    onClick = {
                        open = false
                        viewModel.setReadingScript(if (latin) ReadingScript.CYRL else ReadingScript.LATN)
                    },
                    enabled = !saving,
                    modifier =
                        Modifier.semantics {
                            role = Role.Switch
                            toggleableState = ToggleableState(latin)
                        },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_match_case), contentDescription = null) },
                    trailingIcon = { Switch(checked = latin, onCheckedChange = null, enabled = !saving) },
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

@Composable
private fun AiNote() {
    DropdownMenuItem(
        text = {
            Text(
                stringResource(R.string.player_ai_note),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        },
        onClick = {},
        enabled = false,
        leadingIcon = {
            Icon(
                painterResource(R.drawable.ic_auto_awesome),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        },
    )
}

@Composable
private fun LessonMapSheet(
    map: StepContent.Map,
    onDismiss: () -> Unit,
) {
    TitledSheet(stringResource(R.string.player_lesson_map), onDismiss) { LessonMapView(map) }
}

/** A lesson that ends its own way, as a quick explanation does: its end once the lesson saves, and Done. */
class LessonEndSlot(
    val body: @Composable (LessonPlayerState) -> Unit,
    val done: () -> Unit,
)

@Composable
private fun SavingDone() {
    TaskActions { width ->
        Button(onClick = {}, enabled = false, modifier = width) { Text(stringResource(R.string.player_done)) }
    }
}
