package com.zoonk.android.feature.exam

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.HorizontalAlignmentLine
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.MultiContentMeasurePolicy
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.mock.mockDate
import com.zoonk.android.feature.mock.mockSubject
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.feature.plan.formatPlanDate
import com.zoonk.android.feature.plan.isInAnotherYear
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.ExamViewRunningMocksInner
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlin.time.toJavaInstant

internal val ExamView.hasMockColumns: Boolean get() = mocks.isNotEmpty() || runningMocks.isNotEmpty()

/** Main's `MockColumns`: the mock exams as a section of the page, once there's one taken or running. */
@Composable
internal fun MockColumnsSection(
    exam: ExamView,
    navigator: AppNavigator,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.exam_mocks_title))
        MockColumnsChart(exam, navigator)
    }
}

/**
 * Each taken mock a column filled to its share and the one running outlined, from the row's start, and
 * the exam's flag at its end. Each column opens its mock.
 */
@Composable
internal fun MockColumnsChart(
    exam: ExamView,
    navigator: AppNavigator,
) {
    val taken = exam.mocks.sortedBy { it.finishedAt }
    val labeled = taken.size + exam.runningMocks.size <= LABELED_COLUMNS

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (taken.isNotEmpty()) {
            Text(
                stringResource(
                    if (taken.all {
                            it.scoring == ExamMockSummary.Scoring.NET
                        }
                    ) {
                        R.string.exam_mocks_score
                    } else {
                        R.string.exam_mocks_right_answers
                    },
                ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Layout(
            contents =
                listOf(
                    {
                        taken.forEachIndexed { index, mock ->
                            TakenColumn(
                                mock,
                                labeled = labeled || index == taken.lastIndex,
                                dated = labeled || exam.runningMocks.isEmpty(),
                                crowded = !labeled,
                            ) {
                                mock.blockId?.let { navigator.open(AppRoute.Mock(it.toString())) }
                            }
                        }
                        exam.runningMocks.forEach { mock ->
                            RunningColumn(mock, crowded = !labeled) { navigator.open(AppRoute.Mock(mock.id.toString())) }
                        }
                    },
                    {
                        exam.days.firstOrNull()?.let { first ->
                            ExamFlag(first.date.toJavaLocalDate().takeUnless { exam.namedMonth }, exam.daysEstimated)
                        }
                    },
                ),
            modifier = Modifier.fillMaxWidth(),
            measurePolicy = MockRow,
        )
    }
}

/**
 * Main's row: each column [COLUMN_WIDTH] wide from the start, all narrowing alike only when they'd crowd the row,
 * and the flag at its end; every bar ending on one line, however tall a font makes the labels around it.
 */
private val MockRow =
    MultiContentMeasurePolicy { (columns, flags), constraints ->
        val gap = COLUMN_GAP.roundToPx()
        val flag = flags.map { it.measure(Constraints(maxWidth = constraints.maxWidth / 3)) }
        val flagWidth = flag.sumOf { it.width }
        val gaps = gap * (columns.size + flag.size - 1).coerceAtLeast(0)
        val columnWidth =
            if (columns.isEmpty()) {
                0
            } else {
                ((constraints.maxWidth - flagWidth - gaps) / columns.size)
                    .coerceIn(MIN_COLUMN_WIDTH.roundToPx(), COLUMN_WIDTH.roundToPx())
            }
        val placedColumns = columns.map { it.measure(Constraints.fixedWidth(columnWidth)) }
        val parts = placedColumns + flag
        val bottoms = parts.map { part -> part[BarBottom].takeUnless { it == AlignmentLine.Unspecified } ?: part.height }
        val line = bottoms.maxOrNull() ?: 0
        val height = parts.indices.maxOfOrNull { line - bottoms[it] + parts[it].height } ?: 0

        layout(constraints.maxWidth, height) {
            placedColumns.forEachIndexed { index, column ->
                column.placeRelative(index * (columnWidth + gap), line - bottoms[index])
            }
            flag.forEachIndexed { index, part ->
                part.placeRelative(constraints.maxWidth - part.width, line - bottoms[placedColumns.size + index])
            }
        }
    }

/** Where a column's bar ends, which the row lines every part up on. */
private val BarBottom = HorizontalAlignmentLine(::maxOf)

private fun Modifier.barBottom(): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height, mapOf(BarBottom to placeable.height)) { placeable.place(0, 0) }
    }

/** The share a column fills: right answers, or the net score where wrong answers cost. */
private val ExamMockSummary.share: Float
    get() {
        if (total <= 0) return 0f
        val value = if (scoring == ExamMockSummary.Scoring.NET) measure else correct
        return (value / total).toFloat().coerceIn(0f, 1f)
    }

@Composable
private fun TakenColumn(
    mock: ExamMockSummary,
    labeled: Boolean,
    dated: Boolean,
    crowded: Boolean,
    onOpen: () -> Unit,
) {
    val interactions = remember { MutableInteractionSource() }
    val locale = currentLocale()
    val percent = formatPercent(mock.share.toDouble(), locale)
    val axis =
        axisDate(
            mock.finishedAt
                .toJavaInstant()
                .atZone(ZoneId.systemDefault())
                .toLocalDate(),
            locale,
        )
    val date = if (labeled && dated) listOfNotNull(axis.day, axis.year).joinToString(" ") else mockDate(mock.finishedAt)
    val label = listOf(mockTitle(mock.number), mockSubject(mock.shape), percent, date).filter { it.isNotEmpty() }.joinToString()
    val track = MaterialTheme.colorScheme.surfaceContainerHigh
    val fill = MaterialTheme.colorScheme.tertiary

    Column(
        Modifier.mockColumn(label, if (mock.blockId != null) onOpen else null, interactions),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel(if (labeled) percent else "", strong = true, sans = true, crowded = crowded)
        Box(
            Modifier
                .barBottom()
                .fillMaxWidth()
                .height(BAR_HEIGHT)
                .clip(BAR_SHAPE)
                .indication(interactions, ripple())
                .background(track),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Box(
                Modifier
                    .fillMaxWidth()
                    .fillMaxHeight(maxOf(mock.share, LEAST_FILL))
                    .clip(BAR_SHAPE)
                    .background(fill),
            )
        }
        AxisLabel(axis.takeIf { labeled && dated }, crowded = crowded)
    }
}

@Composable
private fun RunningColumn(
    mock: ExamViewRunningMocksInner,
    crowded: Boolean,
    onOpen: () -> Unit,
) {
    val interactions = remember { MutableInteractionSource() }
    val ink = MaterialTheme.colorScheme.onSurface
    val locale = currentLocale()
    val resume = stringResource(R.string.exam_continue)
    val progress =
        stringResource(
            R.string.testout_answered,
            formatNumber(mock.answered.toDouble(), locale),
            formatNumber(mock.questions.toDouble(), locale),
        )
    val label = listOf(resume, mockTitle(mock.number), progress).joinToString()

    Column(
        Modifier.mockColumn(label, onOpen, interactions),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel("")
        Box(
            Modifier
                .barBottom()
                .fillMaxWidth()
                .height(BAR_HEIGHT)
                .clip(BAR_SHAPE)
                .indication(interactions, ripple())
                .border(2.dp, ink, BAR_SHAPE),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Icon(
                painterResource(R.drawable.ic_play_arrow_filled),
                contentDescription = null,
                modifier = Modifier.padding(bottom = 10.dp).size(16.dp),
                tint = ink,
            )
        }
        ColumnLabel(resume, strong = true, sans = true, crowded = crowded)
    }
}

@Composable
private fun ExamFlag(
    date: LocalDate?,
    estimated: Boolean,
) {
    val locale = currentLocale()
    val today = LocalDate.now()
    val shown = date?.let { formatDate(it, locale, DateStyle.Day, today).replace('\u00A0', ' ') }
    val spoken = shown?.let { if (estimated) stringResource(R.string.plan_date_estimate_spoken, it) else it }
    val axis =
        date?.let { axisDate(it, locale, today) }?.let {
            if (estimated) it.copy(day = stringResource(R.string.plan_date_estimate, it.day)) else it
        }

    Column(
        Modifier.widthIn(max = 96.dp).clearAndSetSemantics { if (spoken != null) contentDescription = spoken },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel("")
        Box(Modifier.barBottom().height(BAR_HEIGHT).padding(bottom = 20.dp), contentAlignment = Alignment.BottomCenter) {
            Icon(painterResource(R.drawable.ic_flag), contentDescription = null, modifier = Modifier.size(20.dp))
        }
        AxisLabel(axis)
    }
}

/** Main's axis date: the day in figures ("3/28", "28/03"), so it fits under its column in any language. */
private data class AxisDate(
    val day: String,
    val year: String?,
)

private fun axisDate(
    date: LocalDate,
    locale: Locale,
    today: LocalDate = LocalDate.now(),
): AxisDate =
    AxisDate(
        day = formatDate(date, locale, DateStyle.Axis, today),
        year = if (isInAnotherYear(date, today)) formatPlanDate(date, today, locale, year = true) else null,
    )

/** The day under a column, and its year on a line of its own once it isn't this year's. */
@Composable
private fun AxisLabel(
    date: AxisDate?,
    crowded: Boolean = false,
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        ColumnLabel(date?.day.orEmpty(), crowded = crowded)
        date?.year?.let { ColumnLabel(it, crowded = crowded) }
    }
}

/** The whole column opens its mock; the press shows on its bar, so a crowded row's words may run past the column. */
private fun Modifier.mockColumn(
    label: String,
    onOpen: (() -> Unit)?,
    interactions: MutableInteractionSource,
): Modifier =
    then(if (onOpen != null) Modifier.clickable(interactions, indication = null, onClick = onOpen) else Modifier)
        .clearAndSetSemantics {
            contentDescription = label
            if (onOpen != null) role = Role.Button
        }

@Composable
private fun ColumnLabel(
    text: String,
    strong: Boolean = false,
    sans: Boolean = false,
    crowded: Boolean = false,
) {
    val weight = if (strong) FontWeight.Medium else null
    val style: TextStyle =
        (if (sans) MaterialTheme.typography.labelMedium else MaterialTheme.zoonkType.data)
            .copy(fontSize = MaterialTheme.typography.labelSmall.fontSize, fontWeight = weight)
    val measurer = rememberTextMeasurer()
    // A column is as narrow as a few letters: at a large font its words shrink to fit it, and a label that
    // can't fit whole even then is left off, as a crowded row's are; the column still names it for TalkBack.
    val line =
        with(LocalDensity.current) {
            MaterialTheme.typography.labelMedium.lineHeight
                .toDp()
        }
    val color = if (strong) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
    // Main's crowded row: the one labeled column keeps its words whole, ending on its edge and running back over the
    // unlabeled columns, never into the next column's words.
    if (crowded) {
        Box(Modifier.fillMaxWidth().height(maxOf(LABEL_HEIGHT, line)), contentAlignment = Alignment.CenterEnd) {
            Text(
                text,
                Modifier.wrapContentWidth(Alignment.End, unbounded = true),
                color = color,
                style = style,
                maxLines = 1,
                softWrap = false,
            )
        }
        return
    }
    BoxWithConstraints(Modifier.height(maxOf(LABEL_HEIGHT, line)), contentAlignment = Alignment.Center) {
        val fits =
            measurer.measure(text, style.copy(fontSize = LABEL_MIN_SIZE), maxLines = 1, softWrap = false).size.width <=
                constraints.maxWidth
        Text(
            if (fits) text else "",
            color = color,
            style = style,
            maxLines = 1,
            softWrap = false,
            autoSize = TextAutoSize.StepBased(minFontSize = LABEL_MIN_SIZE, maxFontSize = style.fontSize),
        )
    }
}

/** Past this many columns their labels would touch, so only the newest keeps its words. */
private const val LABELED_COLUMNS = 4

/** An empty column still shows a sliver of fill, so a zero reads as taken. */
private const val LEAST_FILL = 0.04f
private val BAR_HEIGHT = 96.dp
private val LABEL_HEIGHT = 20.dp
private val LABEL_MIN_SIZE = 5.sp
private val COLUMN_WIDTH = 48.dp
private val MIN_COLUMN_WIDTH = 12.dp
private val COLUMN_GAP = 10.dp

private val BAR_CORNER = 8.dp
private val BAR_SHAPE = RoundedCornerShape(BAR_CORNER)
