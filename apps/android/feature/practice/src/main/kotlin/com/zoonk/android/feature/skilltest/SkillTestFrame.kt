package com.zoonk.android.feature.skilltest

import android.os.SystemClock
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.practice.RunHeader
import com.zoonk.android.feature.practice.RunPages
import com.zoonk.android.feature.practice.learnersRun
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestTarget
import kotlinx.coroutines.delay
import java.util.UUID

/** What a test is of, in the learner's language: a course or a language, and its level; none for a kind newer than the build. */
internal class SkillTestName(
    val title: String,
    val level: String,
) {
    override fun toString() = "$title $level".trim()
}

@Composable
@ReadOnlyComposable
internal fun skillTestName(
    target: SkillTestTarget,
    title: String?,
): SkillTestName =
    when (target) {
        is SkillTestTarget.SkillTestTargetCourseValue -> {
            SkillTestName(title.orEmpty(), courseLevelName(target.value.courseLevel.value, audience = null).orEmpty())
        }

        is SkillTestTarget.SkillTestTargetLanguageLevelValue -> {
            val locale = currentLocale()
            SkillTestName(
                languageName(target.value.targetLanguage, locale).replaceFirstChar { it.titlecase(locale) },
                target.value.level.value
                    .takeUnless { it == UNKNOWN } ?: "",
            )
        }

        is SkillTestTarget.SkillTestTargetUnknownValue -> {
            SkillTestName(title.orEmpty(), "")
        }
    }

internal val SkillTest.isLanguage: Boolean get() = target is SkillTestTarget.SkillTestTargetLanguageLevelValue

/** Where the learner is, and nothing about how they're doing. A language's text and call are parts of it too. */
@Composable
internal fun SittingProgress(sitting: SkillTest) {
    val questions = sitting.total.toInt()
    val groups = if (sitting.isLanguage) listOf(questions, 1, 1) else emptyList()
    val total = if (sitting.isLanguage) questions + 2 else questions
    val done = sitting.answered.toInt() + if (sitting.stage == SkillTest.Stage.SPEAKING) 1 else 0
    val locale = currentLocale()
    val label =
        stringResource(
            if (sitting.isLanguage) R.string.skilltest_part else R.string.skilltest_question,
            formatNumber(minOf(done + 1, total).toDouble(), locale),
            formatNumber(total.toDouble(), locale),
        )
    val segments =
        List(total) {
            when {
                it < done -> TaskSegment.Done
                it == done -> TaskSegment.Current
                else -> TaskSegment.Ahead
            }
        }
    RunHeader { TaskSegments(segments, groups = groups, contentDescription = label, done = done) }
}

/** Never a live region, so TalkBack reads it when asked and not each second. */
@Composable
internal fun ClockFace(secondsLeft: Long) {
    val text = formatClock(secondsLeft * 1000)
    val label = "$text, ${stringResource(R.string.skilltest_time_left)}"
    Column(Modifier.clearAndSetSemantics { contentDescription = label }, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(text, style = MaterialTheme.typography.titleLarge.withTabularFigures())
        // The bar has room for one line of large words.
        if (LocalDensity.current.fontScale < LARGE_FONT_SCALE) {
            Text(
                stringResource(R.string.skilltest_time_left),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall,
            )
        }
    }
}

/** The one number a page of the test is about: its minutes, or how much is left to learn. */
@Composable
internal fun bigNumber(): TextStyle = MaterialTheme.typography.displayLarge.copy(fontSize = 72.sp, lineHeight = 72.sp)

/** The sitting's time: what's left until [deadline], by the device's own time since it started, or the time it stopped with. */
@Composable
internal fun SittingClock(
    deadline: Long?,
    stoppedAt: Long?,
) {
    val left by produceState(secondsUntil(deadline) ?: stoppedAt ?: 0L, deadline, stoppedAt) {
        while (true) {
            value = secondsUntil(deadline) ?: stoppedAt ?: 0L
            if (deadline == null) return@produceState
            val rest = (deadline - SystemClock.elapsedRealtime()) % SECOND_MS
            delay(if (rest > 0) rest else SECOND_MS)
        }
    }
    ClockFace(left)
}

private fun secondsUntil(deadline: Long?): Long? =
    deadline?.let { ((it - SystemClock.elapsedRealtime()).coerceAtLeast(0) + SECOND_MS - 1) / SECOND_MS }

/**
 * A sitting's frame: the time left and its place. Leaving asks first, saying whether the clock runs on after they leave.
 */
@Composable
internal fun SittingFrame(
    sitting: SkillTest,
    deadline: Long?,
    app: AppContainer,
    onClose: () -> Unit,
    question: Question? = null,
    mainAction: (() -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    actions: (@Composable () -> Unit)?,
    leaving: SkillTestCallScreen.Leaving? = null,
    clock: @Composable () -> Unit = { SittingClock(deadline, sitting.secondsLeft) },
    content: @Composable ColumnScope.(part: StepPart, inlineSet: Boolean) -> Unit,
) = RunPages(
    learnersRun(
        skillTestName(sitting.target, sitting.title).toString(),
        app,
        FeedbackTarget(
            SCREEN,
            FeedbackSubmissionContext.ContentKind.ITEM.takeIf { question != null },
            question?.itemId?.let(UUID::fromString),
        ),
    ),
    question = question,
    place = sitting.answered.toInt() + sitting.stage.ordinal * STAGE_PLACES,
    onClose = leaving?.onLeave ?: onClose,
    mainAction = mainAction,
    progress = { SittingProgress(sitting) },
    actions = actions,
    note = note,
    clock = clock,
    exitConfirmation =
        if (leaving != null) {
            leaving.asks
        } else {
            TaskExitConfirmation(
                title = stringResource(R.string.skilltest_leave_title),
                description = stringResource(if (deadline == null) R.string.skilltest_leave_stopped else R.string.skilltest_leave),
                confirm = stringResource(R.string.skilltest_leave_action),
                cancel = stringResource(R.string.skilltest_keep_going),
            )
        },
) { part, inlineSet, _ -> content(part, inlineSet) }

internal const val SCREEN = "skill-test"
private const val UNKNOWN = "unknown_default_open_api"
private const val SECOND_MS = 1_000L
private const val LARGE_FONT_SCALE = 1.5f

/** Past any test's questions, so each stage starts at the top of its own page. */
private const val STAGE_PLACES = 1_000
