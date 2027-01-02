package com.zoonk.schools.student.lesson

import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.audio.LessonSounds
import com.zoonk.android.feature.audio.LocalLessonSounds
import com.zoonk.android.feature.audio.rememberAnswerCues
import com.zoonk.android.feature.player.LessonColumnBeforeFold
import com.zoonk.android.feature.player.LessonMenu
import com.zoonk.android.feature.player.LessonRunScreen
import com.zoonk.android.feature.player.LessonSlots
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.SoundsItem
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.engine.showAttemptInView
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.android.ui.components.LocalAnswerPick
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StopMessage
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeNextStopOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.GivenLesson
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.signing.SignButton
import com.zoonk.schools.student.signing.Signed
import com.zoonk.schools.student.signing.SigningItem
import com.zoonk.schools.student.signing.rememberSigning
import com.zoonk.schools.student.signing.signedWords
import com.zoonk.schools.student.study.NotRead
import com.zoonk.schools.student.study.StudyEnd
import com.zoonk.schools.student.study.StudyLabel
import com.zoonk.schools.student.study.TalkButton
import com.zoonk.schools.student.study.ToToday
import com.zoonk.schools.student.study.WhatsNext
import com.zoonk.schools.student.study.goOn
import com.zoonk.schools.student.study.page
import com.zoonk.schools.ui.ClassGoalLine
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.android.R as ZoonkR

/** A lesson the student's class was given, in the player every app of ours has. */
@Composable
internal fun LessonScreen(
    page: LessonPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.assignmentId) { app.lessons.lesson(page.assignmentId) }
    val state by resource.collectShown()
    // Asked for as it opens, so its end knows.
    val onPath by remember(page.assignmentId) { app.students.nextStop(page.assignmentId) }.collectShown()
    val close: () -> Unit = { navigator.back() }

    when (val shown = state) {
        is LoadState.Loaded -> {
            PlayedLesson(shown.value, onPath.value, app, navigator, close)
        }

        else -> {
            NotRead(shown, resource, navigator, close, gone = stringResource(R.string.school_study_lesson_gone))
        }
    }
}

/** Nobody at a school signs up or subscribes to go on. */
private object NoLimits : LimitNavigator {
    override fun openSignIn() = Unit

    override fun openSubscription() = Unit
}

@Composable
private fun PlayedLesson(
    given: GivenLesson,
    onPath: SeeNextStopOutput?,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
) {
    val model =
        viewModel(key = given.key) {
            SchoolLessonViewModel(
                given,
                app.lessons,
                app.students,
                app.cache,
                app.sessions,
                app.todayChoices,
                app.drafts,
                createSavedStateHandle(),
            )
        }
    VisitOf(model.visit)
    ActOn(model.nextFailed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    ActOn(model.nextOpened) {
        navigator.goOn(LessonPage(it))
    }
    LaunchedEffect(given.lesson, app.sessions.current) { model.open(given.lesson) }

    val played by model.state.collectAsStateWithLifecycle()
    val state = remember(played) { played?.showAttemptInView() }
    val active = state?.takeUnless { it.reviewing }
    val stepId = active?.currentStep?.id
    val result = active?.missedTry ?: stepId?.takeIf { active.phase == LessonPhase.Feedback }?.let(active.results::get)
    // The Solution a student asked for is no miss to hear.
    val isRevealed = (stepId?.let(active.answers::get) as? LessonAnswer.Activity)?.answer.isRevealed
    // A drawn board says right or wrong at each tap, so the answer they add up to makes no sound of its own.
    val heardAlready = active?.currentStep?.isDrawnBoard == true
    var sounds by rememberSaveable { mutableStateOf(true) }
    val pick =
        rememberAnswerCues(
            app.sounds,
            silent = !sounds,
            isCorrect = result?.isCorrect?.takeUnless { isRevealed || heardAlready || !result.checked },
            checkKey = result?.attemptId ?: stepId?.let { Triple(it, active.round(it), active.missedTry != null) },
        )

    val signing = rememberSigning(given.signing, app)
    val words = active?.currentStep?.content?.let(::signedWords)

    CompositionLocalProvider(
        LocalLessonSpeech provides app.speech,
        LocalCodeSandbox provides app.codeSandbox,
        LocalCodeRuns provides app.codeRuns,
        LocalAnswerPick provides pick,
        LocalLessonSounds provides remember(app, sounds) { LessonSounds(app.sounds) { sounds } },
    ) {
        Signed(signing, words) {
            LessonRunScreen(
                given.lesson,
                state,
                model,
                onClose = onClose,
                limits = NoLimits,
                slots =
                    LessonSlots(
                        end = { _, _, unsaved -> LessonEnd(given, onPath, model, navigator, onClose, unsaved) },
                        refused = { refusal -> Refused(refusal) },
                        refusedBar = { refusal -> refusedBar(refusal, onClose, model::retryStart) },
                        header = {
                            SignButton(signing, words)
                            TalkButton(navigator)
                        },
                        menu =
                            LessonMenu(
                                report = { close ->
                                    signing?.let { SigningItem(it, close) }
                                },
                                settings = { _ -> SoundsItem(sounds, onChange = { sounds = it }) },
                            ),
                        showsStreak = false,
                    ),
            )
        }
    }
}

@Composable
private fun Refused(refusal: LessonRefusal) {
    val words =
        when (refusal) {
            LessonRefusal.NotFound -> R.string.school_study_lesson_gone
            else -> R.string.school_study_lesson_not_opened
        }
    LessonColumnBeforeFold { StopMessage(ZoonkR.drawable.ic_error, stringResource(words), description = null) }
}

private fun refusedBar(
    refusal: LessonRefusal,
    onClose: () -> Unit,
    onRetry: () -> Unit,
): @Composable () -> Unit =
    if (refusal == LessonRefusal.NotFound) {
        { TaskActionBar { TaskActions { main -> ToToday(onClose, main) } } }
    } else {
        {
            TaskActionBar {
                TaskActions { main -> Button(onClick = onRetry, modifier = main) { Text(stringResource(ZoonkR.string.player_try_again)) } }
            }
        }
    }

/** What was done and what's next, on its path or in the subject, or the course's certificate after its last. */
@Composable
private fun LessonEnd(
    given: GivenLesson,
    /** What comes next on the path it's on. Null for a lesson that's on none. */
    onPath: SeeNextStopOutput?,
    model: SchoolLessonViewModel,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    unsaved: @Composable RowScope.() -> Unit,
) {
    val after = model.after ?: return PageLoading()
    val heard = given.lesson.steps.any { it.isHeard }
    val goal: @Composable () -> Unit = {
        val age =
            LocalPeopleHere.current.current
                ?.who
                ?.age
        if (!heard && (age == null || age > 7)) {
            after.goal?.let { ClassGoalLine(it, buddies = age != null && age < 13) }
        }
    }
    val certificate = after.certificate
    val next = after.next
    val stop = onPath?.next
    val done: @Composable () -> Unit = {
        OutlinedButton(onClick = onClose) {
            StudyLabel(stringResource(ZoonkR.string.player_done), ZoonkR.drawable.ic_home, heard)
        }
    }
    when {
        certificate != null -> {
            CourseEnd(
                certificate,
                navigator,
                onClose,
                unsaved,
                done,
                heard,
                onOpen = { navigator.open(CertificatePage(certificate.code)) },
            )
        }

        stop != null -> {
            StudyEnd(given.lesson.title, after.finished, navigator, onClose, unsaved, goal, WhatsNext(stop.title, stop.picture)) { main ->
                done()
                Button(onClick = { navigator.goOn(stop.page) }, modifier = main) {
                    StudyLabel(stringResource(R.string.school_study_next), ZoonkR.drawable.ic_arrow_forward, heard)
                }
            }
        }

        // After a path's last activity, what the class does next waits on Today.
        next != null && onPath == null -> {
            StudyEnd(given.lesson.title, after.finished, navigator, onClose, unsaved, goal, WhatsNext(next.title, next.picture)) { main ->
                done()
                Button(onClick = model::openNext, modifier = main, busy = model.isOpeningNext) {
                    StudyLabel(stringResource(ZoonkR.string.player_next_lesson), ZoonkR.drawable.ic_arrow_forward, heard)
                }
            }
        }

        else -> {
            StudyEnd(given.lesson.title, after.finished, navigator, onClose, unsaved, goal) { main ->
                Button(onClick = onClose, modifier = main) {
                    StudyLabel(stringResource(ZoonkR.string.player_done), ZoonkR.drawable.ic_home, heard)
                }
            }
        }
    }
}
