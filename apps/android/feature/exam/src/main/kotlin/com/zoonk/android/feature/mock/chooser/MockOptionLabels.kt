package com.zoonk.android.feature.mock.chooser

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatList
import com.zoonk.api.models.MockLeftOut
import com.zoonk.api.models.MockOption
import com.zoonk.api.models.MockShape

/** Main's `getMockOptionKey`: an option is its kind, day and subject. */
internal val MockOption.key: String
    get() = listOf(kind.value, day?.toString().orEmpty(), area.orEmpty()).joinToString(":")

internal val MockOption.shape: MockShape
    get() = MockShape(area = area, day = day, kind = MockShape.Kind.valueOf(kind.name))

@Composable
internal fun minutesText(minutes: Long): String = formatDuration(minutes * SECONDS_PER_MINUTE, currentLocale())

/** An exam of several tests (an objective test in the morning, a written one in the afternoon), when each is offered on its own. */
internal fun examTests(options: List<MockOption>): Int {
    val offersEachTest = options.any { it.kind == MockOption.Kind.OBJECTIVE || it.kind == MockOption.Kind.WRITTEN }
    return if (offersEachTest) options.firstOrNull { it.kind == MockOption.Kind.FULL }?.sections?.size ?: 0 else 0
}

/** "Day 1", "Half of day 2", "The full exam", "Half the exam", a subject, or one test of several as the notice names it. */
@Composable
internal fun mockOptionName(
    option: MockOption,
    severalDays: Boolean,
    tests: Int = 0,
): String {
    val day = (option.day ?: 1).toInt()
    val section = option.sections?.firstOrNull()
    if (!severalDays && (option.kind == MockOption.Kind.OBJECTIVE || option.kind == MockOption.Kind.WRITTEN) && section != null) {
        return section.name
    }
    if (!severalDays && option.kind == MockOption.Kind.FULL && tests > 1) {
        return if (tests ==
            2
        ) {
            stringResource(R.string.mock_chooser_both_tests)
        } else {
            pluralStringResource(R.plurals.mock_chooser_all_tests, tests, tests)
        }
    }
    if (option.kind == MockOption.Kind.WRITTEN) {
        return stringResource(R.string.mock_chooser_essay)
    }
    if (option.kind == MockOption.Kind.AREA) {
        return option.areas.firstOrNull() ?: option.area ?: stringResource(R.string.mock_chooser_one_subject)
    }
    if (option.kind == MockOption.Kind.HALF) {
        return if (severalDays) stringResource(R.string.mock_chooser_half_day, day) else stringResource(R.string.mock_chooser_half_exam)
    }

    val unpicked = option.leftOut.filter { it.part == MockLeftOut.Part.CHOICE }.mapNotNull { it.name }
    if (unpicked.isNotEmpty()) {
        val names = formatList(unpicked, currentLocale())
        return if (severalDays) {
            stringResource(R.string.mock_chooser_day_without, day, names)
        } else {
            stringResource(R.string.mock_chooser_full_exam_without, names)
        }
    }
    return if (severalDays) stringResource(R.string.mock_chooser_day, day) else stringResource(R.string.mock_chooser_full_exam)
}

/** A test of an exam of several says when it happens, if the notice says; a written test on an exam of several days, its day. */
@Composable
internal fun mockOptionDetail(
    option: MockOption,
    severalDays: Boolean,
): String? {
    // The notice's own words for each session are labels, so they're listed apart, not set in a sentence.
    val sessions =
        option.sections
            ?.takeIf { option.kind != MockOption.Kind.HALF }
            ?.mapNotNull { it.session }
            ?.takeIf { it.isNotEmpty() }
            ?.factsLine()
    if (sessions != null || !severalDays || option.kind != MockOption.Kind.WRITTEN) return sessions
    return stringResource(R.string.mock_chooser_day, (option.day ?: 1).toInt())
}

/** How many questions a mock asks: a written test's questions are its tasks, which the objective count leaves out, so the written part alone counts its essays. */
@Composable
internal fun mockOptionQuestions(option: MockOption): String {
    val questions = (option.sections?.takeIf { it.isNotEmpty() }?.sumOf { it.questions ?: 0 } ?: option.questions).toInt()
    if (option.kind == MockOption.Kind.WRITTEN) {
        val essays = questions.takeIf { it > 0 } ?: maxOf(1, option.written.size)
        return pluralStringResource(R.plurals.mock_chooser_essays, essays, essays)
    }
    return pluralStringResource(R.plurals.exam_questions, questions, questions)
}

private const val SECONDS_PER_MINUTE = 60L
