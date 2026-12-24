package com.zoonk.android.feature.placementtest

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TestContext
import com.zoonk.android.feature.onboarding.setup.SETUP_COLUMN_WIDTH
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.readingBeside

/**
 * A test open on screen, which is a task: its wait and its result keep ✕ alone, and a question ([asking]) names what it
 * tests in the bar, over one segment a question.
 */
internal data class Sitting(
    val asking: Asking? = null,
)

/**
 * A question's top: [title] is what it tests (a chapter, "Reading", a subject), [answered] of [total] its place, and
 * [groups] the runs of questions drawn apart (the language test's reading, listening and check). [left] is what ✕
 * says the learner left; [stop] is set while stopping gives a result, so ✕ offers it beside leaving.
 */
internal data class Asking(
    val title: String,
    val answered: Int,
    val total: Int,
    val left: AnalyticsEvent.TestLeft,
    val groups: List<Int> = emptyList(),
    val stop: TestStop? = null,
    val hasPassage: Boolean = false,
    val fillsPage: Boolean = false,
)

/** A test's question on screen, counting the one shown: a ceiling it can end before, never under what's answered. */
internal fun asking(
    test: TestContext,
    title: String,
    answered: Long,
    total: Long,
    groups: List<Int> = emptyList(),
    stop: TestStop? = null,
    hasPassage: Boolean = false,
    fillsPage: Boolean = false,
) = Sitting(
    Asking(
        title = title,
        answered = answered.toInt(),
        total = maxOf(total, answered + 1).toInt(),
        left = AnalyticsEvent.TestLeft(test, questionNumber = answered + 1),
        groups = groups,
        stop = stop,
        hasPassage = hasPassage,
        fillsPage = fillsPage,
    ),
)

/** The bar's title on a question, over its progress. */
@Composable
internal fun TestTitle(sitting: Sitting?) {
    val asking = sitting?.asking ?: return
    LessonTitle(asking.title)
}

/**
 * One segment a question under the bar, across the question's column: answered ones in the progress blue with no
 * verdict, the current one tinted. TalkBack reads it as "Question 3 of 8".
 */
@Composable
internal fun TestSegments(sitting: Sitting?) {
    val asking = sitting?.asking ?: return
    val segments =
        List(asking.total) { index ->
            when {
                index < asking.answered -> TaskSegment.Done
                index == asking.answered -> TaskSegment.Current
                else -> TaskSegment.Ahead
            }
        }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        val column = if (readingBeside(asking.hasPassage, asking.fillsPage)) Modifier else Modifier.widthIn(max = SETUP_COLUMN_WIDTH)
        TaskSegments(
            segments = segments,
            modifier = column.padding(horizontal = pageMargin()),
            groups = asking.groups,
            contentDescription = stringResource(R.string.onboarding_test_question_progress, asking.answered + 1, asking.total),
            done = asking.answered,
        )
    }
}

/**
 * What ✕ and Back do on a test: open its two ways out while stopping gives a result ([waysOut]), else [leave], which
 * says the learner left a question.
 */
internal fun closeTest(
    sitting: Sitting?,
    waysOut: MutableState<Boolean>,
    leave: () -> Unit,
) {
    if (sitting?.asking?.stop != null) waysOut.value = true else leave()
}

/** A test's ways out behind ✕, while its question offers a stop. */
@Composable
internal fun TestWaysOut(
    sitting: Sitting?,
    waysOut: MutableState<Boolean>,
    busy: Boolean = false,
    leave: () -> Unit,
) = TestWaysOut(sitting?.asking?.stop, waysOut, busy, leave)
