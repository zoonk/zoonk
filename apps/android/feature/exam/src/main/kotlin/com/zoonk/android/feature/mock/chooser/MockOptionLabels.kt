package com.zoonk.android.feature.mock.chooser

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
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
    val offersEachTest = options.any { it.kind == MockOption.Kind.OBJECTIVE }
    return if (offersEachTest) options.firstOrNull { it.kind == MockOption.Kind.FULL }?.sections?.size ?: 0 else 0
}

/** "Day 1", "The full exam", a subject, or one test of several as the notice names it. */
@Composable
internal fun mockOptionName(
    option: MockOption,
    severalDays: Boolean,
    tests: Int = 0,
): String {
    val day = (option.day ?: 1).toInt()
    if (option.kind == MockOption.Kind.OBJECTIVE || option.kind == MockOption.Kind.WRITTEN) {
        val names = option.sections?.map { it.name } ?: option.written
        return if (names.isEmpty()) stringResource(R.string.mock_written_part) else formatList(names, currentLocale())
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
    if (option.kind == MockOption.Kind.AREA) {
        return option.areas.firstOrNull() ?: option.area ?: stringResource(R.string.mock_chooser_one_subject)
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

@Composable
internal fun mockOptionDay(
    option: MockOption,
    severalDays: Boolean,
): String? {
    val partial = option.kind == MockOption.Kind.OBJECTIVE || option.kind == MockOption.Kind.WRITTEN
    return if (severalDays && partial) stringResource(R.string.mock_chooser_day, (option.day ?: 1).toInt()) else null
}

@Composable
internal fun mockOptionSize(option: MockOption): String {
    val count = option.questions.toInt()
    val questions = if (count > 0) pluralStringResource(R.plurals.exam_questions, count, count) else null
    return factsLine(questions, minutesText(option.minutes))
}

private const val SECONDS_PER_MINUTE = 60L
