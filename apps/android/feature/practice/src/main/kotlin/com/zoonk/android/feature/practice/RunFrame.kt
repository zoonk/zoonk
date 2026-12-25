package com.zoonk.android.feature.practice

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.rememberAnswerSounds
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.fillsPage
import com.zoonk.android.feature.questions.hasPassage
import com.zoonk.android.feature.questions.isBankQuestion
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.tutor.TutorAccess
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorConversation
import com.zoonk.android.feature.tutor.TutorQuote
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.lessonTutorSuggestions
import com.zoonk.android.feature.tutor.rememberTutorAccess
import com.zoonk.android.feature.tutor.tutorIdentity
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.api.models.FeedbackSubmissionContext
import java.util.UUID

/**
 * [RunPages] with what only a learner's own run has: a problem to report, a stop to skip and a fight's sounds. A [duel]
 * lands its answers with a fight's. A [spokenTitle] is only for TalkBack, for a run whose screen already shows who it's
 * against (main's spoken `TaskHeaderTitle`).
 */
@Composable
internal fun RunFrame(
    title: String,
    question: Question?,
    place: Int,
    app: AppContainer,
    onClose: () -> Unit,
    mainAction: (() -> Unit)?,
    report: FeedbackTarget?,
    progress: @Composable (asideShown: Boolean) -> Unit,
    actions: (@Composable () -> Unit)?,
    closeHint: String? = null,
    aside: (@Composable ColumnScope.() -> Unit)? = null,
    asideTitle: String? = null,
    asideMenuItem: (@Composable (close: () -> Unit) -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    onNumberKey: ((Int) -> Boolean)? = null,
    verdict: RunVerdict? = null,
    singlePage: Boolean = false,
    spreads: Boolean = true,
    spokenTitle: Boolean = false,
    duel: Boolean = false,
    hasPassage: Boolean = question?.hasPassage == true,
    fillsPage: Boolean = question?.fillsPage == true,
    help: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.(part: StepPart, inlineSet: Boolean, asideShown: Boolean) -> Unit,
) {
    val feedback = report?.let { rememberReportProblem(app, it) }
    val skip = LocalStudyBlockSkip.current
    RunPages(
        title = { LessonTitle(title, if (spokenTitle) Modifier.drawWithContent {} else Modifier) },
        question = question,
        place = place,
        onClose = onClose,
        mainAction = mainAction,
        onPick = rememberAnswerSounds(verdict?.isCorrect, place, duel),
        menu = { item ->
            TaskBlockMenu(
                skip,
                other =
                    if (item == null && feedback == null) {
                        null
                    } else {
                        { close ->
                            item?.invoke(close)
                            feedback?.let { ReportProblemItem(it, close) }
                        }
                    },
            )
        },
        progress = progress,
        actions = actions,
        closeHint = closeHint,
        aside = aside,
        asideTitle = asideTitle,
        asideMenuItem = asideMenuItem,
        note = note,
        onNumberKey = onNumberKey,
        verdict = verdict,
        singlePage = singlePage,
        spreads = spreads,
        hasPassage = hasPassage,
        fillsPage = fillsPage,
        help = help,
        content = content,
    )
}

@Composable
internal fun RunAskButton(
    question: Question,
    run: QuestionRun,
    blockId: String?,
    app: AppContainer,
    navigator: AppNavigator,
) {
    when (val scope = runTutorScope(question, run, blockId)) {
        null -> Unit
        is TutorScope.Lesson -> question.drill?.lesson?.let { IdeasAskButton(it, app, navigator) }
        else -> TutorAskButton(scope, app, navigator, quote = question.question)
    }
}

internal fun runTutorScope(
    question: Question,
    run: QuestionRun,
    blockId: String?,
): TutorScope? {
    val checked = run.phase as? RunPhase.Checked
    return when {
        run.stage == DrillStage.Ideas -> question.drill?.ideasTutorScope
        !question.tutorAvailable || !question.isBankQuestion -> null
        else -> TutorScope.Item(question.itemId, blockId, answered = checked != null, mistakeId = question.mistakeId)
    }
}

internal val Drill.ideasTutorScope: TutorScope.Lesson?
    get() = lesson?.tutorScope

private val Drill.Lesson.tutorScope get() = TutorScope.Lesson(id)

@Composable
internal fun ideasHelp(
    run: QuestionRun,
    drill: Drill?,
    app: AppContainer,
    navigator: AppNavigator,
): (@Composable () -> Unit)? {
    val lesson = drill?.lesson ?: return null
    if (run.stage != DrillStage.Ideas || !canAskBeside(app)) return null
    return {
        val summary by app.learnerSummary.summary.collectShown()
        key(lesson.id) {
            TutorConversation(
                lesson.tutorScope,
                app,
                navigator,
                tutorIdentity(summary.value),
                lessonTutorSuggestions(),
                quote = TutorQuote(lesson.title),
            )
        }
    }
}

@Composable
internal fun IdeasAskButton(
    lesson: Drill.Lesson,
    app: AppContainer,
    navigator: AppNavigator,
) {
    if (spreadShows() && canAskBeside(app)) return
    TutorAskButton(lesson.tutorScope, app, navigator, lessonSuggestions = lessonTutorSuggestions(), quote = lesson.title)
}

/** As beside a lesson's explanation, help beside the screen offers only what the learner can send: a guest keeps the Ask. */
@Composable
private fun canAskBeside(app: AppContainer) = rememberTutorAccess(app) == TutorAccess.Ask

internal fun runReportTarget(
    screen: String,
    question: Question?,
    run: QuestionRun,
): FeedbackTarget? {
    if (question == null || !question.isBankQuestion || run.stage == DrillStage.Ideas) return null
    return FeedbackTarget(screen, FeedbackSubmissionContext.ContentKind.ITEM, UUID.fromString(question.itemId))
}

/** A run belongs to the account that started it: another account signing in gets its own. */
@Composable
internal fun runAccount(app: AppContainer): String? {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    return (session as? SessionState.SignedIn)?.session?.localId
}
