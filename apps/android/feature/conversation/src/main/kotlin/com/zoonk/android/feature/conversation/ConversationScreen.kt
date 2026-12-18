package com.zoonk.android.feature.conversation

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.livecall.LiveCall
import com.zoonk.android.feature.livecall.LiveCallFailure
import com.zoonk.android.feature.livecall.LiveCallPhase
import com.zoonk.android.feature.livecall.LiveConversationCalls
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.doneBeats
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.ending
import com.zoonk.android.feature.story.storyMissions
import com.zoonk.android.feature.story.withMissionsDone
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.CallPage
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationIntro
import com.zoonk.api.models.LanguageConversationResultFeedback
import com.zoonk.api.models.LanguageSpeakingMockFeedback
import kotlinx.coroutines.launch
import java.util.TimeZone
import java.util.UUID

/** Where a call's screens lead: back to where it opened, or to sign-in and Plus. */
interface ConversationExits {
    fun close()

    fun open(route: AppRoute)
}

/**
 * `/conversation/{id}`: a call's intro, the call, its problems and its result, where [ask] ends the bar with the buddy
 * asked about the call.
 */
@Composable
fun ConversationScreen(
    route: AppRoute.Conversation,
    app: AppContainer,
    navigator: AppNavigator,
    ask: @Composable (TutorScope.Call) -> Unit,
) {
    val exits =
        remember(navigator) {
            object : ConversationExits {
                override fun close() = navigator.closeTask()

                override fun open(route: AppRoute) = navigator.open(route)
            }
        }
    val id = remember(route.conversationId) { runCatching { UUID.fromString(route.conversationId) }.getOrNull() }
    if (id == null) {
        NotFound(exits)
        return
    }
    ConversationEntry(id, app, exits, ask, from = route.from, mock = route.mock)
}

/** With [startWith], the call starts as soon as it's read, from the tap that opened it (a checkpoint's Start). */
@Composable
internal fun ConversationEntry(
    id: UUID,
    app: AppContainer,
    exits: ConversationExits,
    ask: @Composable (TutorScope.Call) -> Unit,
    startWith: Boolean? = null,
    from: String? = null,
    mock: String? = null,
    expected: LanguageConversationIntro? = null,
    preview: CallPage? = null,
) {
    val model =
        viewModel(key = "conversation:$id") {
            ConversationViewModel(
                conversationId = id,
                store = app.conversations,
                newCall = { task, soFar ->
                    LiveCall(
                        task,
                        LiveConversationCalls(id, app.api, app.cache),
                        app.callTransports,
                        app.scope,
                        app.analytics,
                        soFar = soFar,
                    )
                },
                ongoing = app.calls,
                timeZone = { TimeZone.getDefault().id },
                prep = DraftPrepTimes(app.drafts, app.sessions),
                scope = app.scope,
            )
        }
    ConversationContent(
        model,
        app.speech,
        exits,
        ask,
        startWith,
        fromExam = from == FROM_EXAM,
        fromMock = mock != null,
        expected = expected,
        preview = preview,
    )
}

@Composable
internal fun ConversationContent(
    model: ConversationViewModel,
    speech: SpeechPlayer,
    exits: ConversationExits,
    ask: @Composable (TutorScope.Call) -> Unit,
    startWith: Boolean? = null,
    fromExam: Boolean = false,
    fromMock: Boolean = false,
    expected: LanguageConversationIntro? = null,
    preview: CallPage? = null,
) {
    val load by model.conversation.collectShown()
    val scope = rememberCoroutineScope()

    CallVisit(model.visit)

    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = exits::close) { padding -> PageLoading(Modifier.padding(padding)) }
        }

        is LoadState.Failed -> {
            if (state.error == ApiError.NotFound) {
                NotFound(exits)
            } else {
                TaskScaffold(onClose = exits::close) { padding ->
                    LoadFailedMessage(onRetry = { scope.launch { model.conversation.refresh() } }, modifier = Modifier.padding(padding))
                }
            }
        }

        LoadState.Empty -> {
            NotFound(exits)
        }

        is LoadState.Loaded -> {
            Conversation(state.value, model, speech, exits, ask, startWith, fromExam, fromMock, expected, preview)
        }
    }
}

@Composable
private fun Conversation(
    stored: LanguageConversation,
    model: ConversationViewModel,
    speech: SpeechPlayer,
    exits: ConversationExits,
    ask: @Composable (TutorScope.Call) -> Unit,
    startWith: Boolean?,
    fromExam: Boolean,
    fromMock: Boolean,
    expected: LanguageConversationIntro?,
    preview: CallPage?,
) {
    val completed = model.completed
    val conversation = remember(completed, stored) { completed?.recode<CompletedLanguageConversation, LanguageConversation>() ?: stored }
    val runningMock = conversation.runningMockId
    if (runningMock != null) {
        RunningMockTask(runningMock, exits, fromMock, confirm = { model.confirmRunningMock() })
        return
    }
    val intro = remember(conversation) { conversation.recode<LanguageConversation, LanguageConversationIntro>() }
    val result = conversation.result
    val title = conversation.title
    // A microphone refused from a problem screen goes back to the intro, where the learner can type instead,
    // unless a dropped call is left to save.
    val launcher =
        rememberCallLauncher(
            model.permission,
            intro,
            onBlocked = model::cancel,
        ) { microphone, takeover -> model.start(conversation, microphone, takeover) }
    val onSubscribe = { exits.open(AppRoute.Subscription) }
    LifecycleResumeEffect(model, startWith) {
        if (startWith != null && result == null && !conversation.locked && (expected == null || expected == intro)) {
            model.startOnce(conversation, startWith)
        }
        onPauseOrDispose {}
    }

    val examTask = conversation.examTask
    val goalId = conversation.goalId
    val from = if (fromExam) FROM_EXAM else null
    val again =
        when {
            conversation.locked || fromMock -> {
                null
            }

            conversation.kind == LanguageConversation.Kind.SPEAKING_MOCK && goalId != null -> {
                AppRoute.Call("speakingMock", goalId.toString(), from = from)
            }

            examTask != null && examTask.sectionId == null && goalId != null -> {
                AppRoute.Call("examSpeaking", goalId.toString(), task = examTask.task.key, from = from)
            }

            examTask != null -> {
                null
            }

            conversation.scenarioId != null && goalId != null -> {
                AppRoute.Call("personal", goalId.toString(), scenarioId = conversation.scenarioId.toString())
            }

            conversation.unit != null -> {
                AppRoute.Call("practice", goalId?.toString(), chapterId = conversation.unit?.chapterId.toString())
            }

            else -> {
                null
            }
        }
    val resultActions =
        ResultActions(
            onContinue = exits::close,
            onClose = exits::close,
            tryAgain =
                again?.let { route ->
                    {
                        exits.close()
                        exits.open(route.copy(after = conversation.id.toString()))
                    }
                },
            yourCalls =
                if (goalId == null || fromExam || fromMock || conversation.locked ||
                    examTask?.sectionId != null
                ) {
                    null
                } else {
                    ({ exits.open(AppRoute.Speaking(history = true)) })
                },
            nextTask =
                examTask?.nextTask?.takeIf { !fromExam }?.let { next ->
                    {
                        exits.close()
                        exits.open(AppRoute.Speaking(task = next))
                    }
                },
        )

    if (result != null) {
        val tutorScope = remember(conversation) { callTutorScope(conversation) }
        // A locked checkpoint's only action is its gate.
        val callAsk: (@Composable () -> Unit)? = if (conversation.locked) null else ({ ask(tutorScope) })
        // A call opened after it ended was celebrated then: it tells what it earned no more.
        val earned =
            remember(completed, fromMock) {
                completed
                    ?.takeUnless { fromMock }
                    ?.let { done ->
                        val id = done.id.toString()
                        withMissionsDone(
                            earnedBeats(
                                Earned(
                                    id = id,
                                    ceremony = done.ceremony,
                                    certificates = done.certificates,
                                    level = done.reached.level,
                                    energy = done.reached.energy,
                                    missions = done.missionMoment?.storyMissions(id),
                                    ending = done.ending(),
                                ),
                            ),
                            done.onboardingMissions.doneBeats(id),
                        )
                    }.orEmpty()
            }
        val wayOn = resultActions.nextTask.takeIf { examTask != null } ?: exits::close
        val wayOnLabel =
            if (examTask?.nextTask != null && resultActions.nextTask != null) R.string.conversation_next_task else R.string.steps_continue

        Story(
            beats = earned,
            live = completed != null,
            onClose = exits::close,
            navigate = exits::open,
            goalId = conversation.goalId,
            lastActions = { main ->
                if (examTask == null && conversation.exam == null) {
                    resultActions.tryAgain?.let { retry ->
                        OutlinedButton(onClick = retry) { Text(stringResource(R.string.conversation_call_again)) }
                    }
                }
                Button(onClick = wayOn, modifier = main) { Text(stringResource(wayOnLabel)) }
            },
            openingSound = SoundCue.Done,
            opening = { page ->
                when {
                    conversation.kind == LanguageConversation.Kind.SPEAKING_MOCK -> {
                        SpeakingMockResult(conversation, resultActions, callAsk, page)
                    }

                    examTask != null -> {
                        ExamSpeakingResult(conversation, examTask, resultActions, callAsk, page)
                    }

                    else -> {
                        CelebrationScope(play = completed != null && !page.returned) {
                            ConversationResult(
                                conversation = conversation,
                                result = result,
                                speech = speech,
                                onContinue = exits::close,
                                onClose = exits::close,
                                onSubscribe = onSubscribe,
                                ask = callAsk,
                                page = page,
                                actions = resultActions,
                            )
                        }
                    }
                }
            },
        )
        return
    }

    val call = model.call
    val callState = call?.state?.collectAsStateWithLifecycle()?.value
    val save = model.save
    val locked = conversation.locked || callState?.failure == LiveCallFailure.PlusRequired
    val problemActions =
        CallProblemActions(
            onClose = exits::close,
            onRetry = { launcher.start(false) },
            onTakeover = { launcher.start(true) },
            onCreateAccount = { exits.open(AppRoute.Login) },
            onSubscribe = onSubscribe,
        )
    val dropped =
        if (call != null &&
            callState != null
        ) {
            droppedCall(call.continuing, callState.phase, callState.failure, launcher.micBlocked)
        } else {
            null
        }

    when {
        call != null && callState != null && dropped != null -> {
            val actions =
                DroppedCallActions(
                    onEnd = call::hangUp,
                    onRetry = problemActions.onRetry,
                    onTakeover = problemActions.onTakeover,
                    onTypeInstead = launcher.typeInstead,
                    onCreateAccount = problemActions.onCreateAccount,
                    onSubscribe = onSubscribe,
                )
            DroppedCallScreen(dropped, callState.limit, conversation.character.name, title, actions, conversation.lockReason)
        }

        callState == null || callState.failure == LiveCallFailure.PlusRequired -> {
            val action: @Composable () -> Unit = {
                CallAccess(
                    preview,
                    null,
                    exits,
                    conversation.lockReason,
                    locked,
                ) {
                    val label =
                        if (examTask == null &&
                            conversation.exam == null
                        ) {
                            stringResource(R.string.conversation_call, conversation.character.name)
                        } else {
                            null
                        }
                    CallStartActions(launcher, conversation.character.name, label = label)
                }
            }
            if (examTask != null) {
                val prepStartedAt by model.prepStartedAt.collectAsStateWithLifecycle(null)
                ExamTaskIntro(conversation, examTask, prepStartedAt, model::startPrep, exits::close, actions = action)
            } else {
                CallIntro(intro, onClose = exits::close, actions = action)
            }
        }

        save == CallSave.Ended || save == CallSave.TakenOver -> {
            val kind = if (save == CallSave.TakenOver) CallProblemKind.TakenOver else CallProblemKind.SaveEnded
            CallProblem(kind, title, problemActions)
        }

        callState.phase == LiveCallPhase.Failed && save == null -> {
            CallProblem(CallProblemKind.Failed(callState.failure ?: LiveCallFailure.Connect, callState.limit), title, problemActions)
        }

        // One screen from the call to its save, so the transcript keeps its place when the call ends.
        else -> {
            val ended =
                if (save != null || callState.phase == LiveCallPhase.Ended) {
                    EndedCall(save ?: CallSave.Saving, grading = conversation.grades, onRetry = model::saveAgain, onClose = exits::close)
                } else {
                    null
                }
            ConversationLive(
                speech = speech,
                conversation = conversation,
                call = callState,
                continuing = call.continuing,
                actions =
                    LiveCallActions(
                        onEnd = model::end,
                        onHelp = call::help,
                        onMute = call::toggleMute,
                        onSend = call::sendText,
                        onTyping = call::typed,
                    ),
                ended = ended,
            )
        }
    }
}

private const val FROM_EXAM = "exam"

/**
 * A task of a mock still running has no result to show until the mock ends: it goes back to the mock, which opened it, or
 * opens it when it was opened from anywhere else. A cached read can outlive its sitting, so only one made on this visit
 * ([confirm]) sends the learner away; once it finds the sitting over, the screen shows the result.
 */
@Composable
private fun RunningMockTask(
    mockId: UUID,
    exits: ConversationExits,
    fromMock: Boolean,
    confirm: suspend () -> UUID?,
) {
    LaunchedEffect(mockId) {
        val running = confirm() ?: return@LaunchedEffect
        exits.close()
        if (!fromMock) exits.open(AppRoute.Mock(running.toString()))
    }
    TaskScaffold(onClose = exits::close) { padding -> PageLoading(Modifier.padding(padding)) }
}

/** The buddy's scope on a call's result: the call, its own goal, and what the result shows that its suggestions start from. */
internal fun callTutorScope(conversation: LanguageConversation): TutorScope.Call {
    val result = conversation.result
    val kind =
        when {
            conversation.kind == LanguageConversation.Kind.SPEAKING_MOCK -> {
                val mock = (result?.feedback as? LanguageConversationResultFeedback.LanguageSpeakingMockFeedbackValue)?.value
                TutorScope.Call.Kind.SpeakingMock(
                    graded =
                        mock != null && mock !is LanguageSpeakingMockFeedback.LanguageSpeakingMockFeedbackUnknownValue,
                )
            }

            conversation.examTask != null -> {
                val feedback = (result?.feedback as? LanguageConversationResultFeedback.ExamSpeakingFeedbackValue)?.value
                TutorScope.Call.Kind.ExamTask(graded = feedback?.criteria.orEmpty().isNotEmpty())
            }

            else -> {
                val feedback = (result?.feedback as? LanguageConversationResultFeedback.LanguageCallFeedbackValue)?.value
                TutorScope.Call.Kind.Practice(
                    feedback?.let {
                        TutorScope.Call.Feedback(
                            missedGoal = conversation.objectives.any { objective -> !objective.met },
                            fix = it.improve != null,
                            word = it.pronunciation.firstOrNull()?.word,
                        )
                    },
                )
            }
        }
    return TutorScope.Call(conversation.id.toString(), conversation.goalId?.toString(), kind)
}

/** A speaking mock and an exam task are graded on the exam's criteria when they end, which takes longer. */
private val LanguageConversation.grades: Boolean
    get() = kind == LanguageConversation.Kind.SPEAKING_MOCK || examTask != null

/**
 * A call's start from the learner's tap. The microphone is asked for first, and the call is reserved
 * only once the learner answered, since its time starts then. A refused microphone reserves nothing:
 * the learner can type instead, or allow it in the settings, which clears the refusal on return.
 */
@Stable
internal class CallLauncher(
    val micBlocked: Boolean,
    val canAskAgain: Boolean,
    val start: (takeover: Boolean) -> Unit,
    val typeInstead: () -> Unit,
)

internal class CallPermission {
    private var asked: LanguageConversationIntro? = null
    private var previewId: UUID? = null
    private var takeover = false
    private var granted by mutableStateOf(false)
    var denied by mutableStateOf(false)
        private set

    fun ask(
        intro: LanguageConversationIntro,
        takeover: Boolean,
        previewId: UUID?,
    ) {
        denied = false
        this.previewId = previewId
        this.takeover = takeover
        asked = intro
    }

    fun answered(allowed: Boolean) {
        if (asked == null) return
        granted = allowed
        denied = !allowed
    }

    fun take(
        intro: LanguageConversationIntro,
        previewId: UUID?,
    ): Boolean? {
        if (!granted) return null
        val answer = takeover.takeIf { asked == intro && this.previewId == previewId }
        clear()
        return answer
    }

    fun clear() {
        asked = null
        previewId = null
        takeover = false
        denied = false
        granted = false
    }

    val ready get() = granted
    val takeOver get() = takeover
}

@Composable
internal fun rememberCallLauncher(
    request: CallPermission,
    intro: LanguageConversationIntro,
    previewId: UUID? = null,
    onBlocked: () -> Unit = {},
    start: (microphone: Boolean, takeover: Boolean) -> Unit,
): CallLauncher {
    val context = LocalContext.current
    val activity = LocalActivity.current
    val currentStart by rememberUpdatedState(start)
    val currentOnBlocked by rememberUpdatedState(onBlocked)
    val allowed = { ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED }
    val permission =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            request.answered(granted)
            if (request.denied) currentOnBlocked()
        }
    LifecycleResumeEffect(request.ready, intro) {
        request.take(intro, previewId)?.let { currentStart(true, it) }
        if (allowed()) request.clear()
        onPauseOrDispose {}
    }
    return CallLauncher(
        micBlocked = request.denied,
        canAskAgain =
            request.denied && activity != null &&
                ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.RECORD_AUDIO),
        start = { asked ->
            if (allowed()) {
                currentStart(true, asked)
            } else {
                request.ask(intro, asked, previewId)
                permission.launch(Manifest.permission.RECORD_AUDIO)
            }
        },
        typeInstead = {
            val takeover = request.takeOver
            request.clear()
            currentStart(false, takeover)
        },
    )
}

@Composable
internal fun NotFound(exits: ConversationExits) {
    TaskScaffold(onClose = exits::close) { padding ->
        NotFoundMessage(onGoHome = { exits.open(AppRoute.Today) }, Modifier.padding(padding))
    }
}
