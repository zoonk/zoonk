package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.LifecycleStartEffect
import com.zoonk.android.R
import com.zoonk.android.feature.activities.play.MicrophoneNote
import com.zoonk.android.feature.activities.play.PlayBar
import com.zoonk.android.feature.activities.play.PlayBridgePages
import com.zoonk.android.feature.activities.play.PlayFrame
import com.zoonk.android.feature.activities.play.PlayMenuItems
import com.zoonk.android.feature.activities.play.PlaySet
import com.zoonk.android.feature.activities.play.PlaySetView
import com.zoonk.android.feature.activities.play.PlayStage
import com.zoonk.android.feature.activities.play.PlayWork
import com.zoonk.android.feature.activities.play.PlayedPages
import com.zoonk.android.feature.activities.play.rememberPlaySet
import com.zoonk.android.feature.activities.play.rememberPlayStart
import com.zoonk.android.feature.activities.play.toPlayedSet
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.StepMenuItem
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswerPlayed
import com.zoonk.api.models.PlayedSet

private enum class PlayView { Bridge, Set, Result }

/** A lesson's set on the learner's instrument: the bridge, the playing, and what was played. */
@Composable
internal fun PlayPractice(
    lesson: PlayableLesson,
    state: LessonPlayerState,
    screen: LessonScreen,
    step: LessonStep,
    set: PlaySet,
    viewModel: LessonPlayerViewModel,
    onClose: () -> Unit,
    ask: @Composable () -> Unit,
    actions: @Composable RowScope.(items: StepMenuItem?) -> Unit,
) {
    val kept = PlayWork.decode(state.practiceWork[PlayWork.KEY], set)
    val model = rememberPlaySet(step.id, set, kept)
    val requestStart = rememberPlayStart(model)
    val start = { requestStart(false) }
    val work = model.snapshot.toKeep
    val isDone = model.snapshot.stage == PlayStage.Done
    val isChecked = state.phase == LessonPhase.Feedback

    val view =
        when {
            state.bridge -> PlayView.Bridge
            isChecked || isDone -> PlayView.Result
            else -> PlayView.Set
        }

    LaunchedEffect(kept) { kept?.let(model::restore) }

    val isRunning = model.snapshot.stage.isRunning
    val keptPart = remember { mutableStateOf<Int?>(null) }

    // The last sound ends the set, so it's kept with the result on screen too. A set only opened again keeps nothing: that
    // would count as work, and keep out newer notes on their way.
    LaunchedEffect(work, view, isRunning) {
        if (model.snapshot.stage == PlayStage.Idle || state.phase != LessonPhase.Playing || !work.isStarted) return@LaunchedEffect
        val isMidPart = isRunning && work.part == keptPart.value
        keptPart.value = work.part
        viewModel.dispatch(LessonAction.PracticeEdit(step.id, PlayWork.KEY, work.encode(), waits = isMidPart))
        if (!isRunning) viewModel.sendPlace()
    }
    LifecycleStartEffect(viewModel) { onStopOrDispose { viewModel.sendPlace() } }

    LaunchedEffect(isDone, state.phase, view) {
        if (isDone && view == PlayView.Result && state.phase == LessonPhase.Playing && !state.checkFailed) {
            viewModel.select(LessonAnswer.Activity(work.toAnswer(set)))
            viewModel.check()
        }
    }

    PlayFrame(
        model = model,
        title = lesson.title,
        isPlaying = view == PlayView.Set,
        onClose = onClose,
        actions = { actions(if (view == PlayView.Set) ({ close -> PlayMenuItems(model, start, close) }) else null) },
        progress = { Segments(screen.segments, state) },
        note =
            when {
                view == PlayView.Bridge && !model.hasListened -> {
                    { MicrophoneNote() }
                }

                view == PlayView.Result && state.checkFailed -> {
                    { Text(stringResource(R.string.player_practice_error), color = MaterialTheme.colorScheme.error) }
                }

                else -> {
                    null
                }
            },
        bottomBar = {
            when (view) {
                PlayView.Bridge -> {
                    TaskActionBar {
                        LessonStepActions({ viewModel.dispatch(LessonAction.GoBack) }, screen.canGoBack, ask) { main ->
                            OutlinedButton(onClick = {
                                viewModel.dispatch(LessonAction.Continue)
                                model.start(along = true)
                            }) { Text(stringResource(set.says.along)) }
                            Button(
                                onClick = {
                                    viewModel.dispatch(LessonAction.Continue)
                                    start()
                                },
                                modifier = main,
                                trailingIcon = enterHint(),
                            ) { Text(stringResource(R.string.activities_play_start)) }
                        }
                    }
                }

                PlayView.Set -> {
                    PlayBar(model, start)
                }

                PlayView.Result -> {
                    TaskActionBar {
                        LessonStepActions({ viewModel.dispatch(LessonAction.GoBack) }, isChecked && screen.canGoBack, ask) { main ->
                            OutlinedButton(
                                enabled = isChecked,
                                onClick = {
                                    viewModel.dispatch(LessonAction.TryAgain)
                                    model.startOver()
                                    start()
                                },
                            ) { Text(stringResource(R.string.activities_play_again)) }
                            Button(
                                onClick = { if (isChecked) viewModel.dispatch(LessonAction.Continue) else viewModel.check() },
                                modifier = main,
                                busy = !isChecked && !state.checkFailed,
                                trailingIcon = enterHint(),
                            ) {
                                val label = if (state.checkFailed) R.string.load_failed_try_again else R.string.activities_play_continue
                                Text(stringResource(label))
                            }
                        }
                    }
                }
            }
        },
    ) {
        when (view) {
            PlayView.Bridge -> {
                val bridge = step.practice?.bridge
                PlayBridgePages(model) {
                    Eyebrow(stringResource(R.string.player_in_practice))
                    bridge?.let {
                        QuestionTitle(it.title)
                        RichText(it.text, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }

            PlayView.Set -> {
                PlaySetView(model)
            }

            PlayView.Result -> {
                val played = (state.answers[step.id] as? LessonAnswer.Activity)?.answer?.played ?: work.toPlayedSet(set)
                PlayedPages(
                    set,
                    played,
                    title = {
                        QuestionTitle(
                            stringResource(if (played.listened) set.says.played else set.says.playedAlong),
                        )
                    },
                    explanation = {
                        step.explanation?.let { RichText(it, style = MaterialTheme.typography.bodyLarge) }
                    },
                )
            }
        }
    }
}

private val LessonStep.explanation: String?
    get() =
        ((content as? StepContent.Activity)?.frame?.check as? ActivityCheck.ActivityCheckExploreValue)?.value?.explanation

private val LessonStepAnswerActivityAnswer.played: PlayedSet?
    get() =
        (this as? LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerPlayedValue)?.value?.let {
            PlayedSet(listened = it.listened, parts = it.parts)
        }

private fun PlayWork.toAnswer(set: PlaySet): LessonStepAnswerActivityAnswer {
    val played = toPlayedSet(set)
    return LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerPlayedValue(
        LessonStepAnswerActivityAnswerPlayed(LessonStepAnswerActivityAnswerPlayed.Kind.PLAYED, played.listened, played.parts),
    )
}
