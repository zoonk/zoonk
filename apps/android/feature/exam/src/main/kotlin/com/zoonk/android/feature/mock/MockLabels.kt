package com.zoonk.android.feature.mock

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.MockExamSectionsInner
import com.zoonk.api.models.MockShape
import kotlin.math.floor
import kotlin.math.roundToLong
import kotlin.time.Instant

@Composable
fun mockTitle(number: Long): String = stringResource(R.string.mock_title, number)

@Composable
fun mockSectionTitle(section: MockExamSectionsInner): String =
    section.name ?: stringResource(R.string.mock_section_number, section.index.toInt() + 1)

@Composable
fun mockQuestionPlace(
    number: Int,
    total: Int,
    area: String? = null,
): String =
    area?.let { stringResource(R.string.mock_question_place_area, number, total, it) }
        ?: stringResource(R.string.mock_question_place, number, total)

/** A one-subject mock exam is told apart by its subject; a full or half one needs no label. */
fun mockSubject(shape: MockShape?): String = if (shape?.kind == MockShape.Kind.AREA) shape.area.orEmpty() else ""

/** "Oct 28", or "Oct 28, 2025" in another year, in the device's time zone as main writes it in the browser's. */
@Composable
fun mockDate(finishedAt: Instant): String = formatMomentDay(finishedAt, currentLocale())

/**
 * What a finished mock exam certainly was: its score where wrong answers cost points, else its right answers, as
 * [points] once part of a point counted, in its list too, so one list says one unit.
 */
@Composable
fun mockMeasure(
    mock: ExamMockSummary,
    points: Boolean = mock.hasPartMarks,
): String? {
    if (mock.total <= 0 || mock.shape?.kind == MockShape.Kind.WRITTEN) return null

    val locale = currentLocale()
    if (mock.scoring == ExamMockSummary.Scoring.NET) {
        return stringResource(R.string.mock_net_score, formatNumber(mock.measure, locale), mock.total)
    }
    val correct = mock.shownCorrect
    val plural = if (points) R.plurals.mock_points_of else R.plurals.mock_right_answers
    return pluralStringResource(plural, floor(correct).toInt(), formatNumber(correct, locale), mock.total)
}

/** Partial credit reads to the hundredth. */
private val ExamMockSummary.shownCorrect: Double get() = (correct * HUNDREDTHS).roundToLong() / HUNDREDTHS

val ExamMockSummary.hasPartMarks: Boolean get() = shownCorrect != floor(shownCorrect)

private const val HUNDREDTHS = 100.0
