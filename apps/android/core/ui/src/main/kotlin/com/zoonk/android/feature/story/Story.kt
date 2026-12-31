package com.zoonk.android.feature.story

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.Visit
import com.zoonk.android.data.VisitOutcome
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.stages.toRoad
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageAlign
import com.zoonk.android.ui.components.StepBackButton
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.focusReadingAction
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.OwnedCertificateFacts
import com.zoonk.api.models.StudyStoryGoalShare
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException

/** Where no host is provided, the story still shows, silent, and marks nothing. */
@Immutable
class StoryHost(
    val upNext: (@Composable (UpNextStory) -> Unit)? = null,
    val learnerBuddy: @Composable () -> LearnerSummaryBuddy? = { null },
    val soundsOn: @Composable () -> Boolean = { true },
    val sounds: Sounds? = null,
    val markMilestoneShown: (UUID) -> Unit = {},
    val markCertificateShown: (String) -> Unit = {},
    val wearGlasses: (suspend (BuddyGlasses) -> Boolean)? = null,
    /** Where the week's screen can ask for a daily reminder; without it, the week shows alone. */
    val reminders: StudyReminderStore? = null,
    /** Starts an offered next level, and says whether it did; [openNextLevel] then leaves the story for it. */
    val keepGoing: (suspend (NextLevel) -> Boolean)? = null,
    val openNextLevel: () -> Unit = {},
    /** The test of the level a certificate is for, until it's passed. */
    val certificateTest: @Composable (OwnedCertificateFacts) -> AppRoute? = { null },
)

val LocalStoryHost = staticCompositionLocalOf { StoryHost() }

@Immutable
class StoryEnd(
    val arrives: Boolean,
    val back: (() -> Unit)?,
    val total: Int,
    val position: Int,
    val onClose: () -> Unit,
)

@Composable
fun StoryDots(end: StoryEnd) {
    StepDots(end.total, end.position)
}

@Immutable
class StoryOpening(
    val after: Int,
    val next: ((shown: Int) -> Unit)?,
    val returned: Boolean,
    val doneBusy: Boolean = false,
    val doneNote: (@Composable () -> Unit)? = null,
)

@Immutable
class UpNextStory(
    val goalId: UUID,
    val next: GoalNextView,
    val end: StoryEnd,
    /** What the finished task offers beside what's next, such as a chapter's test. */
    val extra: (@Composable () -> Unit)?,
    /** The lesson-start cap holding the next stop. */
    val held: Limit.Reached? = null,
)

/**
 * A screen plays its beat (motion, sound, haptic) once, when Continue first opens it in a [live] story; Back, a screen seen
 * again and a story read back later are still and silent. Reaching a milestone's or a certificate's screen marks it seen.
 */
@Composable
fun Story(
    beats: List<StoryBeat>,
    live: Boolean,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    testedOut: Boolean = false,
    openingSound: SoundCue? = null,
    headerActions: @Composable RowScope.() -> Unit = {},
    opening: (@Composable (StoryOpening) -> Unit)? = null,
    next: StoryNext? = null,
    extra: (@Composable () -> Unit)? = null,
    ending: (@Composable (StoryEnd) -> Unit)? = null,
    fallbackEnding: (@Composable (StoryEnd) -> Unit)? = null,
    lastActions: (@Composable (main: Modifier) -> Unit)? = null,
    onDone: (() -> Unit)? = null,
    doneBusy: Boolean = false,
    doneNote: (@Composable () -> Unit)? = null,
    duelRematch: DuelRematch? = null,
) {
    val host = LocalStoryHost.current
    val learnerBuddy = host.learnerBuddy()
    val buddy = learnerBuddy.momentBuddy()
    val soundsOn = host.soundsOn()
    val sounds = host.sounds
    val view = LocalView.current
    val tracker = LocalEventTracker.current
    val hasOpening = opening != null
    val upNext =
        next?.ready?.let { shown ->
            val goal = next.goalId ?: return@let null
            host.upNext?.let { draw -> @Composable { story: StoryEnd -> draw(UpNextStory(goal, shown, story, extra, next.held)) } }
        }
    val end = ending ?: upNext ?: fallbackEnding
    val hasEnd = end != null
    val last = beats.size - (if (hasEnd) 0 else 1)
    val first = if (live) 0 else last

    var index by rememberSaveable { mutableIntStateOf(if (hasOpening) OPENING else first) }
    var furthest by rememberSaveable { mutableIntStateOf(index) }
    var fresh by rememberSaveable { mutableStateOf(live && !hasOpening) }
    // Made again after a rotation, the screen shows as it finished.
    var drawn by rememberSaveable { mutableIntStateOf(NONE) }
    var lead by rememberSaveable { mutableIntStateOf(if (hasOpening) 1 else 0) }
    var cancelHaptics by remember(view) { mutableStateOf<(() -> Unit)?>(null) }
    val total = lead + beats.size + (if (hasEnd) 1 else 0)

    LifecycleResumeEffect(view) {
        onPauseOrDispose {
            cancelHaptics?.invoke()
            cancelHaptics = null
        }
    }

    fun report(at: Int) {
        tracker.track(AnalyticsEvent.StoryScreenShown(total, lead + at + 1, beats.getOrNull(at)?.screen ?: "next"))
    }

    fun opened(at: Int) {
        val beat = beats.getOrNull(at) ?: return
        if (!beat.unseen) return
        when (beat) {
            is StoryBeat.Milestone -> host.markMilestoneShown(beat.milestoneId)
            is StoryBeat.Certificate -> host.markCertificateShown(beat.code)
            else -> Unit
        }
    }

    fun go(next: Int) {
        cancelHaptics?.invoke()
        cancelHaptics = null
        val isNew = live && next > furthest
        if (isNew) {
            furthest = next
            opened(next)
            cancelHaptics = beats.getOrNull(next)?.let { sounds?.play(it.sound, view, silent = !soundsOn) }
            report(next)
        }
        fresh = isNew
        index = next
    }

    val restored = remember { drawn != NONE }
    LaunchedEffect(Unit) {
        if (!live || restored) return@LaunchedEffect
        if (hasOpening) {
            cancelHaptics = openingSound?.let { sounds?.play(it, view, silent = !soundsOn) }
        } else {
            val beat = beats.firstOrNull() ?: return@LaunchedEffect
            opened(0)
            cancelHaptics = sounds?.play(beat.sound, view, silent = !soundsOn)
            report(0)
        }
    }

    val position = index.coerceAtMost(last)
    var accepted by rememberSaveable { mutableStateOf(emptyMap<String, Boolean>()) }
    val arrives = remember(index, position, fresh) { fresh && position == index && drawn != position }
    SideEffect {
        index = position
        drawn = position
    }

    BackHandler(enabled = position > 0 || (hasOpening && position == 0)) { go(position - 1) }

    StoryKeys(onClose) {
        if (position == OPENING) {
            val goesOn = beats.isNotEmpty() || hasEnd
            opening?.invoke(
                StoryOpening(
                    after = beats.size + (if (hasEnd) 1 else 0),
                    next =
                        { shown: Int ->
                            lead = shown
                            go(0)
                        }.takeIf { goesOn },
                    returned = furthest > OPENING,
                    doneBusy = !goesOn && doneBusy,
                    doneNote = doneNote.takeUnless { goesOn },
                ),
            )
            return@StoryKeys
        }

        val beat = beats.getOrNull(position)
        if (beat == null) {
            val story =
                StoryEnd(
                    arrives = arrives,
                    back = { go(beats.size - 1) }.takeIf { beats.isNotEmpty() || hasOpening },
                    total = total,
                    position = lead + position,
                    onClose = onClose,
                )
            end?.invoke(story)
            return@StoryKeys
        }

        val isLast = position == last && !hasEnd
        val taken = accepted[beat.id] == true
        // As on main, any answer ends the ask: "Not now" shows the week, and going back shows Continue.
        val ask =
            key(beat.id) {
                val reminder = (beat as? StoryBeat.Week)?.reminder
                val reminders = host.reminders
                if (live && beat.id !in accepted && reminder != null && reminders != null) {
                    rememberReminderAsk(reminder, reminders)
                } else {
                    null
                }
            }
        val choice = ask?.choice ?: key(beat.id) { beatChoice(beat, host, wearsGlasses = learnerBuddy != null) }?.takeUnless { taken }

        ResultScreen {
            TaskScaffold(
                onClose = onClose,
                modifier = modifier,
                title = { StepDots(total, lead + position) },
                actions = headerActions,
                note = choice?.note ?: doneNote.takeIf { isLast },
                bottomBar = {
                    key(beat.id) {
                        BeatBar(
                            beat = beat,
                            canGoBack = position > 0 || hasOpening,
                            onBack = { go(position - 1) },
                            onChoose = { accept -> accepted = accepted + (beat.id to accept) },
                            onNext = { if (position < last) go(position + 1) else onDone?.invoke() },
                            busy = isLast && doneBusy,
                            lastActions = lastActions.takeIf { isLast },
                            choice = choice,
                            navigate = navigate,
                            rematch = duelRematch?.onOpen?.takeIf { beat is StoryBeat.DuelOutcome && !beat.won },
                        )
                    }
                },
            ) { padding ->
                CelebrationScope(play = arrives) {
                    key(beat.id) {
                        Stage(
                            Modifier.padding(padding),
                            align = if (beat is StoryBeat.NextLevel) StageAlign.Start else StageAlign.Center,
                        ) {
                            when (beat) {
                                is StoryBeat.Done -> {
                                    DoneScreen(beat, buddy, testedOut, arrives)
                                }

                                is StoryBeat.DuelOutcome -> {
                                    DuelShowdown(beat, buddy, arrives, duelRematch.takeUnless { beat.won })
                                }

                                is StoryBeat.Level -> {
                                    LevelScreen(beat)
                                }

                                is StoryBeat.Energy -> {
                                    EnergyScreen(beat, arrives)
                                }

                                is StoryBeat.Missions -> {
                                    MissionsScreen(beat, buddy)
                                }

                                is StoryBeat.MissionDone -> {
                                    MissionDoneScreen(beat, buddy)
                                }

                                is StoryBeat.Milestone -> {
                                    MilestoneScreen(beat, buddy, arrives, accepted[beat.id])
                                }

                                is StoryBeat.Certificate -> {
                                    CertificateScreen(beat, arrives)
                                }

                                is StoryBeat.Chapter -> {
                                    ChapterScreen(beat, arrives)
                                }

                                is StoryBeat.Week -> {
                                    WeekScreen(beat, ask, reminded = taken)
                                }

                                is StoryBeat.Block -> {
                                    val stage = beat.stage
                                    if (stage == null) {
                                        BlockDoneScreen(beat)
                                    } else {
                                        val goal = stage.goal
                                        val level = goal.level?.takeUnless { it == StudyStoryGoalShare.Level.UNKNOWN_DEFAULT_OPEN_API }
                                        StageEnd(
                                            stage.number,
                                            stage.road.toRoad(level?.value ?: goal.displayName),
                                            buddy.look,
                                            goal.before,
                                            goal.after,
                                            when {
                                                goal.kind == StudyStoryGoalShare.Kind.EXAM -> ShareOf.Exam(goal.displayName)
                                                level != null -> ShareOf.Level(level.value)
                                                else -> ShareOf.Goal
                                            },
                                        )
                                    }
                                }

                                is StoryBeat.StageWon -> {
                                    StageWonScreen(beat, buddy, arrives)
                                }

                                is StoryBeat.NextLevel -> {
                                    NextLevelOffer(beat.offer) { navigate(AppRoute.CatalogCourse(it.courseId.toString())) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * What a beat asks the learner: [label] accepts it, "Not now" goes on without it. Once [saved], the story goes on, or [then].
 * A [failed] that isn't null holds its line's room in the bar before it shows, so the stage stays where it is.
 */
@Stable
internal class BeatChoice(
    val label: String,
    val visit: Visit,
    val saved: VisitOutcome<Unit>,
    val busy: Boolean,
    val onAccept: () -> Unit,
    val note: (@Composable () -> Unit)? = null,
    val failed: Boolean? = null,
    val then: (() -> Unit)? = null,
)

@Composable
private fun beatChoice(
    beat: StoryBeat,
    host: StoryHost,
    wearsGlasses: Boolean,
): BeatChoice? {
    val glasses = (beat as? StoryBeat.Milestone)?.glasses
    val wear = host.wearGlasses
    val offer = (beat as? StoryBeat.NextLevel)?.offer?.takeUnless { it is NextLevel.Related }
    val keepGoing = host.keepGoing

    return when {
        wearsGlasses && glasses != null && wear != null -> {
            val model = viewModel(key = "story-glasses") { StoryChoiceViewModel(wear) }
            BeatChoice(
                label = stringResource(R.string.ceremony_wear),
                visit = model.visit,
                saved = model.saved,
                busy = model.busy,
                onAccept = { model.accept(glasses) },
                failed = model.failure.value != null,
            )
        }

        offer != null && keepGoing != null -> {
            val model = viewModel(key = "story-next-level") { StoryChoiceViewModel(keepGoing) }
            BeatChoice(
                label = stringResource(R.string.story_next_level_keep_going),
                visit = model.visit,
                saved = model.saved,
                busy = model.busy,
                onAccept = { model.accept(offer) },
                note = if (model.failure.value != null) ({ SuggestionSaveError() }) else null,
                then = host.openNextLevel,
            )
        }

        else -> {
            null
        }
    }
}

@Composable
private fun BeatBar(
    beat: StoryBeat,
    canGoBack: Boolean,
    onBack: () -> Unit,
    onChoose: (accept: Boolean) -> Unit,
    onNext: () -> Unit,
    busy: Boolean,
    lastActions: (@Composable (main: Modifier) -> Unit)?,
    choice: BeatChoice?,
    navigate: (AppRoute) -> Unit,
    rematch: (() -> Unit)? = null,
) {
    var chosen by rememberSaveable(beat.id) { mutableStateOf(false) }
    val leave = if (lastActions != null) ({ chosen = true }) else onNext
    val open = choice.takeUnless { chosen }
    if (choice != null) {
        VisitOf(choice.visit)
        ActOn(choice.saved) {
            onChoose(true)
            (choice.then ?: leave)()
        }
    }

    TaskActionBar {
        choice?.failed?.let { failed ->
            Box(if (failed && open != null) Modifier else Modifier.clearAndSetSemantics {}.drawWithContent {}) { SuggestionSaveError() }
        }
        TaskActions(
            back = if (canGoBack && open == null) ({ StepBackButton(onClick = onBack) }) else null,
        ) { width ->
            val main = if (chosen) width.focusOnShow() else width.focusReadingAction()
            if (open != null) {
                OutlinedButton(
                    onClick = {
                        onChoose(false)
                        leave()
                    },
                    enabled = !open.busy,
                ) { Text(stringResource(R.string.ceremony_not_now)) }
            }
            // A lost fight that can be fought again now: the bar offers it, or going on.
            if (rematch != null && open == null) {
                OutlinedButton(onClick = onNext) { Text(stringResource(R.string.checkpoint_later)) }
            }
            // The certificate stays in their certificates, so until its level's test is passed the test is what's offered.
            if (beat is StoryBeat.Certificate) {
                val view = stringResource(R.string.certificates_view)
                val test = LocalStoryHost.current.certificateTest(beat.facts)
                OutlinedButton(onClick = { navigate(test ?: AppRoute.Certificate(beat.code)) }) {
                    if (test == null) {
                        Text(stringResource(R.string.story_view), Modifier.semantics { contentDescription = view })
                    } else {
                        Text(stringResource(R.string.skilltest_take))
                    }
                }
            }
            when {
                open != null -> {
                    Button(onClick = open.onAccept, modifier = main, busy = open.busy) { Text(open.label) }
                }

                rematch != null -> {
                    Button(onClick = rematch, modifier = main) { Text(stringResource(R.string.session_block_rematch)) }
                }

                lastActions != null -> {
                    lastActions(main)
                }

                else -> {
                    Button(onClick = onNext, modifier = main, busy = busy) { Text(stringResource(R.string.steps_continue)) }
                }
            }
        }
    }
}

private class StoryChoiceViewModel<T>(
    private val save: suspend (T) -> Boolean,
) : ViewModel() {
    private var pending by mutableStateOf(false)
    val visit = Visit { pending = false }
    val saved = visit.outcome<Unit>()
    val failure = visit.outcome<Unit>()
    val busy: Boolean get() = pending || saved.value != null

    fun accept(choice: T) {
        if (busy) return
        val started = visit.number
        pending = true
        failure.clear()
        viewModelScope.launch {
            val succeeded =
                try {
                    save(choice)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    false
                } finally {
                    if (started == visit.number) pending = false
                }
            if (succeeded) saved.send(started, Unit) else failure.send(started, Unit)
        }
    }
}

@Composable
fun StoryKeys(
    onClose: () -> Unit,
    content: @Composable () -> Unit,
) {
    val keys = remember { TaskBarKeys(mainButtons = true) }
    Box(
        Modifier.screenKeys { event ->
            when (event.key) {
                Key.Enter, Key.NumPadEnter -> keys.press(TaskBarKey.Main)
                Key.Escape -> true.also { onClose() }
                else -> false
            }
        },
    ) {
        CompositionLocalProvider(LocalTaskBarKeys provides keys) { content() }
    }
}

private const val OPENING = -1
private const val NONE = -2
