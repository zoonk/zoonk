package com.zoonk.android.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.roundToTotal
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CourseChapter
import com.zoonk.api.models.CoursePlanEstimate
import com.zoonk.api.models.CoursePlanEstimateAreas
import com.zoonk.api.models.CoursePlanEstimateCalendar
import com.zoonk.api.models.CoursePlanExample

internal val CoursePlanEstimate.dated: CoursePlanEstimateAreas?
    get() = (this as? CoursePlanEstimate.CoursePlanEstimateAreasValue)?.value

/**
 * Main's `CoursePlanWindow`: how many lessons the course has and its first ones, an example before anyone's level is
 * known. An exam course has no block: its date and the first screen already say how it runs.
 */
@Composable
internal fun CoursePlanSection(
    chapters: List<CourseChapter>,
    beside: Boolean,
    modifier: Modifier = Modifier,
) {
    val lessons = chapters.sumOf { it.lessonCount }.toInt()
    val first = chapters.firstOrNull { it.lessons.isNotEmpty() }
    if (lessons == 0 || first == null) return

    val headline = @Composable { LessonsHeadline(lessons) }
    val firstLessons = @Composable { FirstLessons(first) }
    val title = @Composable { SectionTitle(stringResource(R.string.catalog_example_plan)) }

    // Main puts the first lessons beside the headline from `@3xl`.
    if (beside) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(28.dp)) {
            title()
            Row(horizontalArrangement = Arrangement.spacedBy(48.dp)) {
                Column(Modifier.weight(1f)) { headline() }
                Column(Modifier.weight(1f)) { firstLessons() }
            }
        }
    } else {
        Column(modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(28.dp)) {
            title()
            headline()
            firstLessons()
        }
    }
}

/** Main's `BigQuantity`: the number large, its words around it as they are. */
@Composable
internal fun bigQuantity(
    text: String,
    quantity: String,
): AnnotatedString {
    val big = MaterialTheme.typography.displaySmall
    val start = text.indexOf(quantity)

    return buildAnnotatedString {
        if (start < 0) {
            append(text)
            return@buildAnnotatedString
        }

        append(text.substring(0, start))
        withStyle(SpanStyle(fontSize = big.fontSize, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)) {
            append(quantity)
        }
        append(text.substring(start + quantity.length))
    }
}

@Composable
private fun BigLine(text: AnnotatedString) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium.withTabularFigures())
}

@Composable
private fun ResultLine(text: String) {
    Text(
        text,
        modifier = Modifier.widthIn(max = RESULT_LINE_WIDTH),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyLarge,
    )
}

@Composable
private fun LessonsHeadline(lessons: Int) {
    val count = formatNumber(lessons.toDouble(), currentLocale())

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        BigLine(bigQuantity(pluralStringResource(R.plurals.catalog_plan_lessons, lessons, lessons), count))
        ResultLine(stringResource(R.string.catalog_plan_how))
    }
}

/** The first chapter's first lessons, as a new learner meets them. */
@Composable
private fun FirstLessons(chapter: CourseChapter) {
    val steps =
        chapter.lessons.take(FIRST_LESSONS).map { lesson ->
            DayStep(
                id = lesson.id.toString(),
                title = lesson.title,
                detail = null,
                minutes = lesson.estimatedMinutes.toDouble(),
                state = DayStepState.Ahead,
            )
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.catalog_plan_first_lessons), style = MaterialTheme.zoonkType.sectionTitle)
        DayList(steps)
    }
}

/** A list's title with its numbers at the end, as main's day and workload headers. */
@Composable
internal fun FactsRow(
    title: String,
    facts: String?,
    modifier: Modifier = Modifier,
) {
    FlowRow(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, itemVerticalAlignment = Alignment.Bottom) {
        Text(title, modifier = Modifier.padding(end = 12.dp), style = MaterialTheme.zoonkType.sectionTitle)
        if (facts != null) {
            Text(
                facts,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }
    }
}

private const val FIRST_LESSONS = 3
