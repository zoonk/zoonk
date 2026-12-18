package com.zoonk.android.feature.player

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isSaved
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.accountFailure
import com.zoonk.android.feature.activities.code.ExerciseHelp
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.code.LocalExerciseHelp
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.audio.rememberAnswerSounds
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.mindmaps.item
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.challengeProgress
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.engine.showAttemptInView
import com.zoonk.android.feature.player.engine.verdict
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonOutline
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.LessonForms
import com.zoonk.android.feature.player.steps.LocalChallengeTeam
import com.zoonk.android.feature.player.steps.LocalLessonForms
import com.zoonk.android.feature.savedlessons.LessonBookmark
import com.zoonk.android.feature.savedlessons.rememberLessonSaves
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.tutor.LocalTutorResources
import com.zoonk.android.feature.tutor.TutorAccess
import com.zoonk.android.feature.tutor.TutorConversation
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.lessonTutorResources
import com.zoonk.android.feature.tutor.lessonTutorSuggestions
import com.zoonk.android.feature.tutor.rememberTutorAccess
import com.zoonk.android.feature.tutor.tutorIdentity
import com.zoonk.android.feature.wait.rememberFirstLessonTries
import com.zoonk.android.feature.wait.rememberWaitingGoal
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalAnswerPick
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.FeedbackSubmissionContext
import kotlinx.coroutines.launch
import java.util.UUID

/** `/learn/{lessonId}`: the lesson's screens, its outline while it waits to be written, or a visitor's way in. */
@Composable
fun LessonRouteScreen(
    route: AppRoute.Lesson,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = remember(route.lessonId) { app.lessonPlayer.lesson(route.lessonId) }
    val cachedOnEntry = remember(resource) { resource.state.value.value is LessonLoad.Ready }
    val load by resource.collectShown()
    LaunchedEffect(resource) {
        if (cachedOnEntry && route.stop == null) resource.refresh()
    }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    if (!session.isResolved) {
        LessonFrame(title = null, onClose = navigator::closeTask, scrolls = false) { PageLoading() }
        return
    }
    val signedIn = session is SessionState.SignedIn
    val scope = rememberCoroutineScope()
    val exits =
        remember(navigator) {
            object : LessonPlayerExits {
                override fun close() = navigator.closeTask()

                override fun open(route: AppRoute) = navigator.open(route)

                override fun replace(route: AppRoute) = navigator.leaveTaskFor(route)
            }
        }

    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            LessonFrame(title = null, onClose = exits::close, scrolls = false) { PageLoading() }
        }

        is LoadState.Failed -> {
            val gone = state.error == ApiError.NotFound
            LessonFrame(
                title = null,
                onClose = exits::close,
                bottomBar = if (gone) lessonAccessBar(LessonRefusal.NotFound, onRetry = {}, exits = exits) else null,
            ) {
                if (gone) {
                    LessonAccessScreen(LessonRefusal.NotFound, onRetry = {})
                } else {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                }
            }
        }

        LoadState.Empty -> {
            LessonFrame(
                title = null,
                onClose = exits::close,
                bottomBar = lessonAccessBar(LessonRefusal.NotFound, onRetry = {}, exits = exits),
            ) {
                LessonAccessScreen(LessonRefusal.NotFound, onRetry = {})
            }
        }

        is LoadState.Loaded -> {
            when (val lesson = state.value) {
                is LessonLoad.Ready -> {
                    PlayingLesson(route, app, lesson, navigator, exits)
                }

                is LessonLoad.SessionRequired -> {
                    GuestGate(lesson.outline, app, navigator, exits)
                }

                is LessonLoad.NotGenerated -> {
                    if (signedIn) {
                        WaitingLesson(
                            route,
                            app,
                            lesson.outline,
                            exits,
                            lessonBlockSkip(route, app, navigator),
                        )
                    } else {
                        GuestGate(lesson.outline, app, navigator, exits)
                    }
                }
            }
        }
    }
}

/** A lesson's screens, played from [load]; [endSlot] ends it its own way. */
@Composable
internal fun PlayingLesson(
    route: AppRoute.Lesson,
    app: AppContainer,
    load: LessonLoad.Ready,
    navigator: AppNavigator,
    exits: LessonPlayerExits,
    endSlot: LessonEndSlot? = null,
) {
    val viewModel =
        viewModel(key = "lesson:${route.lessonId}") {
            LessonPlayerViewModel(
                lessonId = route.lessonId,
                studySessionId = route.sessionId,
                firstAnswer = route.firstAnswer,
                replayStep = route.replay,
                startsForGoalId = route.goalId ?: route.tried?.goalId,
                tried = route.tried != null,
                tapped = navigator.takeLessonTap(route),
                openStop =
                    route.stop?.let {
                        val ref = StopRef(UUID.fromString(it.goalId), it.key)
                        suspend { app.goalStops.start(ref) }
                    },
                store = app.lessonPlayer,
                cache = app.cache,
                sessions = app.sessions,
                choices = app.todayChoices,
                drafts = app.drafts,
                // A lesson to try ends saying where it fits, for anyone.
                endsAsGuest = {
                    route.tried != null || (route.fromCatalog && (app.sessions.state.value as? SessionState.SignedIn)?.isGuest == true)
                },
                activeGoalId = {
                    app.learnerSummary.summary.state.value.value
                        ?.activeGoalId
                        ?.toString()
                },
                lessonStarted = app.catalog.lessonStarted[route.lessonId],
                chapters = app.goalContent,
                analytics = app.analytics,
                saved = createSavedStateHandle(),
                hosted = endSlot != null,
                runStarting = { id -> id.toUuidOrNull()?.let(app.savedLessons::runStarting) ?: { it } },
                profile = app.learningProfile,
                readingScripts = app.readingScripts,
                takes = app.spokenTakes,
                markPlanRevealed = app.onboarding::markPlanRevealed,
            )
        }
    VisitOf(viewModel.visit)
    ActOn(viewModel.openElsewhere) { if (navigator.currentRoute == route) exits.replace(it) }
    ActOn(viewModel.ruleSaveFailed) { app.snackbars.show(R.string.suggestion_save_failed) }
    ActOn(viewModel.soundSaveFailed) { app.snackbars.show(R.string.settings_preferences_save_failed) }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.session
    val played by viewModel.state.collectAsStateWithLifecycle()
    val state = remember(played) { played?.showAttemptInView() }
    val ending by viewModel.ending.collectAsStateWithLifecycle()
    val profile by app.learningProfile.profile.collectShown()
    val summary by app.learnerSummary.summary.collectShown()

    val goal = summary.value?.activeGoalId
    val viewKey =
        remember(goal, route.lessonId, signedIn) {
            if (goal != null && signedIn != null) runCatching { LessonViewKey(goal, UUID.fromString(route.lessonId)) }.getOrNull() else null
        }
    val forms =
        viewKey?.let { key ->
            app.lessonPresentations.views[key].collectShown().value.value?.let { view ->
                LessonForms(view, key, app.lessonPresentations)
            }
        }
    val resources = lessonTutorResources(load.lesson.language)
    val suggestions =
        if (load.lesson.tutorSuggestions.isEmpty()) {
            lessonTutorSuggestions(resources)
        } else {
            remember(load.lesson) { load.lesson.tutorSuggestions.map { TutorSuggestion(it.label, it.id.value) } }
        }
    val identity = tutorIdentity(summary.value)
    val canAsk = rememberTutorAccess(app) == TutorAccess.Ask
    val asksWhy = load.lesson.goalConnection != null
    val tutor =
        remember(app, navigator, identity, suggestions, canAsk, asksWhy) {
            lessonTutor(app, navigator, identity, suggestions, canAsk, asksWhy)
        }

    LaunchedEffect(load.lesson, signedIn) {
        viewModel.open(load.lesson)
    }

    val bookmark =
        lessonBookmark(
            app,
            summary.value?.activeGoalId,
            route.lessonId,
            (viewModel.lessonSaved ?: load.lesson.saved).takeUnless {
                endSlot !=
                    null
            },
        )

    val hasChallenge = remember(load.lesson) { load.lesson.steps.any { it.content is StepContent.Challenge } }
    val team =
        if (hasChallenge) {
            app.lessonPlayer
                .challengeTeam(route.lessonId)
                .collectShown()
                .value.value
        } else {
            null
        }

    val active = state?.takeUnless { it.reviewing }
    val challenge = active?.challengeProgress
    val missedTry = active?.missedTry
    val result =
        missedTry ?: active?.takeIf { it.phase == LessonPhase.Feedback }?.let { shown ->
            shown.currentStep?.id?.let(shown.results::get)
        }
    val checkKey =
        result?.attemptId ?: active?.let { shown -> shown.currentStep?.id?.let { Triple(it, shown.round(it), missedTry != null) } }
    // The Solution a learner asked for is no miss to hear, though it counts as one.
    val revealed = (active?.currentStep?.id?.let(active.answers::get) as? LessonAnswer.Activity)?.answer.isRevealed
    val pickSound =
        rememberAnswerSounds(
            if (challenge == null) {
                result?.isCorrect?.takeUnless { revealed }
            } else {
                challenge.result?.let { it.verdict == Verdict.Correct }
            },
            if (challenge == null) checkKey else active.currentStep?.id to challenge.screen,
        )
    CompositionLocalProvider(
        LocalLessonForms provides forms,
        LocalTutorResources provides resources,
        LocalLessonSpeech provides app.speech,
        LocalCodeSandbox provides app.codeSandbox,
        LocalCodeRuns provides app.codeRuns,
        // Main offers hints only in a lesson's own player, and never in its quick check.
        LocalExerciseHelp provides
            ExerciseHelp(route.lessonId, app.activityHints.takeIf { state?.quickCheck == null }) {
                viewModel.dispatch(LessonAction.Hinted(it))
            },
        LocalChallengeTeam provides team,
        LocalAnswerPick provides pickSound,
    ) {
        val saveReport = rememberSaveFailureReport(app, "lesson-end")
        // Main reports the screen in view from a lesson's menu, and nothing from a host's lesson (an explanation) or from the
        // map and a screen that came without an id, which have no server id to name.
        val stepId = state?.currentStep?.id?.let { id -> runCatching { UUID.fromString(id) }.getOrNull() }
        val stepReport = rememberReportProblem(app, FeedbackTarget("lesson-step", FeedbackSubmissionContext.ContentKind.STEP, stepId))
        LessonPlayer(
            load.lesson,
            state,
            ending,
            viewModel,
            exits,
            navigator,
            tutor,
            endSlot,
            waitingGoal = route.tried?.goalId?.let { rememberWaitingGoal(app, it) },
            buddy = summary.value?.buddy,
            freeLessons = { freeLessons(app) },
            onReportSaveFailure = saveReport::open,
            bookmark = bookmark,
            blockSkip = if (endSlot == null) lessonBlockSkip(route, app, navigator, viewModel.blockSessionId) else StudyBlockSkipAction(),
            stepReport = stepReport.takeIf { endSlot == null && stepId != null },
            soundsEnabled = profile.value?.soundsEnabled,
        )
    }
}

internal fun lessonTutor(
    app: AppContainer,
    navigator: AppNavigator,
    identity: TutorIdentity,
    suggestions: List<TutorSuggestion>,
    canAsk: Boolean,
    asksWhy: Boolean,
) = LessonTutor(identity, suggestions, canAsk) { context, offeredSuggestions, offer, taken, dismiss ->
    TutorConversation(
        context.scope,
        app,
        navigator,
        identity,
        offeredSuggestions,
        offer,
        taken,
        quote = context.quote,
        asksWhy = asksWhy,
        onDismiss = dismiss,
    )
}

/**
 * The player's bookmark for a lesson of the library whose run started ([served] says whether it's saved, as the run or a
 * save the server took since says), saved from the active goal: none without one, since the save needs it.
 */
@Composable
private fun lessonBookmark(
    app: AppContainer,
    goalId: UUID?,
    lessonId: String,
    served: Boolean?,
): (@Composable () -> Unit)? {
    val id = remember(lessonId) { runCatching { UUID.fromString(lessonId) }.getOrNull() }
    if (goalId == null || id == null) return null
    val saves = rememberLessonSaves(app.savedLessons, goalId, app.snackbars)
    val states by saves.states.collectAsStateWithLifecycle()
    served ?: return null
    val saved = states.isSaved(id, served)
    return { LessonBookmark(saved) { saves.set(id, !saved) } }
}

@Composable
internal fun Modifier.onLessonInput(onInput: () -> Unit): Modifier {
    val currentOnInput by rememberUpdatedState(onInput)
    return pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            val up = waitForUpOrCancellation(PointerEventPass.Initial)
            if (up != null && (up.position - down.position).getDistance() <= viewConfiguration.touchSlop) currentOnInput()
        }
    }.onPreviewKeyEvent {
        if (it.type == KeyEventType.KeyDown && it.key != Key.Tab && it.key != Key.Escape) currentOnInput()
        false
    }
}

/** A task's frame for what shows before the lesson's screens: its title, and leaving. */
@Composable
internal fun LessonFrame(
    title: String?,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    bottomBar: (@Composable () -> Unit)? = null,
    scrolls: Boolean = true,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    content: @Composable () -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        modifier = modifier,
        title = { title?.let { LessonTitle(it) } },
        reserveActions = true,
        actions = { TaskBlockMenu(blockSkip) },
        bottomBar = bottomBar,
        lonePage = true,
    ) { padding ->
        val scroll = if (scrolls) Modifier.verticalScroll(rememberScrollState()) else Modifier
        Box(Modifier.fillMaxSize().padding(padding).then(scroll)) { content() }
    }
}

/**
 * A lesson's screens load, and a lesson is written, only with a session, so a visitor opens it as a
 * guest at once (main's `LessonGuestGate`); the guest keeps everything if they make an account later.
 */
@Composable
private fun GuestGate(
    outline: LessonOutline,
    app: AppContainer,
    navigator: AppNavigator,
    exits: LessonPlayerExits,
) {
    var attempt by rememberSaveable { mutableStateOf(0) }
    var failure by rememberSaveable { mutableStateOf<AccountFailure?>(null) }

    LaunchedEffect(attempt) {
        failure = null
        failure = (app.account.startAsGuest() as? SignInResult.Failed)?.let { accountFailure(it.error, it.code) }
    }

    GuestGateView(outline, failure, onClose = exits::close, onLogIn = { navigator.open(AppRoute.Login) }, onRetry = { attempt++ })
}

@Composable
internal fun GuestGateView(
    outline: LessonOutline,
    failure: AccountFailure?,
    onClose: () -> Unit,
    onLogIn: () -> Unit,
    onRetry: () -> Unit,
) {
    val failed = failure != null

    LessonFrame(
        title = outline.title,
        onClose = onClose,
        bottomBar =
            if (failed) {
                {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedButton(onClick = onLogIn, modifier = Modifier.weight(1f)) {
                            Text(stringResource(R.string.gate_log_in))
                        }
                        Button(onClick = onRetry, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.player_try_again)) }
                    }
                }
            } else {
                null
            },
    ) {
        LessonColumnBeforeFold {
            Text(outline.description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            if (failed) {
                Text(
                    stringResource(R.string.player_open_failed),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            } else {
                Row(
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.player_opening_lesson), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun WaitingLesson(
    route: AppRoute.Lesson,
    app: AppContainer,
    outline: LessonOutline,
    exits: LessonPlayerExits,
    blockSkip: StudyBlockSkipAction,
) {
    val resource = app.lessonPlayer.lesson(route.lessonId)
    val viewModel =
        viewModel(key = "writing:${route.lessonId}") {
            LessonWritingViewModel(
                lessonId = route.lessonId,
                store = app.lessonPlayer,
                generations = { LiveGenerationSource(app.api, it) },
                cache = app.cache,
                sessions = app.sessions,
            )
        }
    val session by app.sessions.state.collectAsStateWithLifecycle()

    val summary by app.learnerSummary.summary.collectShown()

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect((session as? SessionState.SignedIn)?.session) {
        viewModel.open()
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { viewModel.followReadiness() }
    }

    val goalId = summary.value?.activeGoalId?.toString()
    LessonWaitingScreen(
        outline,
        viewModel,
        exits,
        readLesson = resource::refresh,
        goalId = goalId,
        blockSkip = blockSkip,
        buddy = summary.value?.buddy,
        freeLessons = { freeLessons(app) },
        lessons = rememberFirstLessonTries(app, goalId, route.lessonId, exits::open),
    )
}

/** How many lessons a free learner starts in 30 days, as the server counts them, for the gate's cells. */
@Composable
private fun freeLessons(app: AppContainer): Int? {
    val allowance by app.subscriptions.allowance.collectShown()
    return allowance.value
        ?.item(AllowanceItem.Kind.LESSON_START)
        ?.rollingLimit
        ?.toInt()
}

@Composable
private fun lessonBlockSkip(
    route: AppRoute.Lesson,
    app: AppContainer,
    navigator: AppNavigator,
    sessionId: String? = route.sessionId,
): StudyBlockSkipAction {
    if (sessionId == null) return StudyBlockSkipAction()
    val lessonId = route.lessonId.toUuidOrNull() ?: return StudyBlockSkipAction()
    return studyBlockSkip(app, navigator) { it.lessonId == lessonId }
}
