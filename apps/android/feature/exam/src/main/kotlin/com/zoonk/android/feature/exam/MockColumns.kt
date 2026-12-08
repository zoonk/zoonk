package com.zoonk.android.feature.exam

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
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
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.ExamViewRunningMocksInner
import com.zoonk.api.models.ExamViewScoring
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

internal val ExamView.hasMockColumns: Boolean get() = mocks.isNotEmpty() || runningMocks.isNotEmpty() || nextMock != null

/** Main's `MockColumns`: the mock exams as a section of the page, once there's one taken, running or planned. */
@Composable
internal fun MockColumnsSection(
    exam: ExamView,
    navigator: AppNavigator,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(
            stringResource(R.string.exam_mocks_title),
            detail =
                if (exam.mocks.isEmpty()) {
                    null
                } else {
                    stringResource(
                        if (exam.scoring.method ==
                            ExamViewScoring.Method.NET
                        ) {
                            R.string.exam_mocks_score
                        } else {
                            R.string.exam_mocks_right_answers
                        },
                    )
                },
        )
        MockColumnsChart(exam, navigator)
    }
}

/**
 * Each taken mock a column filled to its share, the one running outlined, the next one dashed, the
 * plan's later mocks as stubs up to the exam's flag. Each column opens its mock.
 */
@Composable
internal fun MockColumnsChart(
    exam: ExamView,
    navigator: AppNavigator,
) {
    val taken = exam.mocks.sortedBy { it.finishedAt }
    val stubs = (exam.remainingPlannedMocks ?: 0).toInt()
    val labeled = taken.size + exam.runningMocks.size + (if (exam.nextMock != null) 1 else 0) <= LABELED_COLUMNS
    val stubsLabel = if (stubs > 0) pluralStringResource(R.plurals.exam_mocks_planned, stubs, stubs) else null

    Layout(
        contents =
            listOf(
                {
                    taken.forEachIndexed { index, mock ->
                        TakenColumn(mock, labeled = labeled || index == taken.lastIndex) {
                            mock.blockId?.let { navigator.open(AppRoute.Mock(it.toString())) }
                        }
                    }
                    exam.runningMocks.forEach { mock ->
                        RunningColumn(mock) { navigator.open(AppRoute.Mock(mock.id.toString())) }
                    }
                    exam.nextMock?.let { next ->
                        NextColumn(next.date?.toJavaLocalDate(), next.questions.toInt()) {
                            navigator.open(AppRoute.Challenge(next.planItemId.toString()))
                        }
                    }
                },
                { if (stubs > 0) PlannedStubs(stubs) },
                {
                    exam.days.firstOrNull()?.let { first ->
                        ExamFlag(first.date.toJavaLocalDate().takeUnless { exam.namedMonth }, exam.daysEstimated)
                    }
                },
            ),
        modifier = Modifier.fillMaxWidth().semantics { stubsLabel?.let { stateDescription = it } },
        measurePolicy = mockRow(stubs),
    )
}

/**
 * Main's row: each column [COLUMN_WIDTH] wide, all narrowing alike only when they'd crowd the row,
 * the stubs taking what's left up to the flag, which ends the row; every bar ending on one line, however
 * tall a font makes the labels around it.
 */
private fun mockRow(stubs: Int) =
    MultiContentMeasurePolicy { (columns, stubParts, flags), constraints ->
        val gap = COLUMN_GAP.roundToPx()
        val flag = flags.map { it.measure(Constraints(maxWidth = constraints.maxWidth / 3)) }
        val flagWidth = flag.sumOf { it.width }
        val gaps = gap * (columns.size + stubParts.size + flag.size - 1).coerceAtLeast(0)
        val stubsLeast = if (stubParts.isEmpty()) 0 else stubsMinWidth(stubs).roundToPx()
        val columnWidth =
            if (columns.isEmpty()) {
                0
            } else {
                ((constraints.maxWidth - flagWidth - gaps - stubsLeast) / columns.size)
                    .coerceIn(MIN_COLUMN_WIDTH.roundToPx(), COLUMN_WIDTH.roundToPx())
            }
        val placedColumns = columns.map { it.measure(Constraints.fixedWidth(columnWidth)) }
        val stubsWidth = (constraints.maxWidth - columnWidth * columns.size - flagWidth - gaps).coerceAtLeast(0)
        val placedStubs = stubParts.map { it.measure(Constraints.fixedWidth(stubsWidth)) }
        val parts = placedColumns + placedStubs + flag
        val bottoms = parts.map { part -> part[BarBottom].takeUnless { it == AlignmentLine.Unspecified } ?: part.height }
        val line = bottoms.maxOrNull() ?: 0
        val height = parts.indices.maxOfOrNull { line - bottoms[it] + parts[it].height } ?: 0

        layout(constraints.maxWidth, height) {
            var x = 0
            parts.forEachIndexed { index, part ->
                part.placeRelative(x, line - bottoms[index])
                x += part.width + gap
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
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val percent = formatPercent(mock.share.toDouble(), locale)
    val date = mockDate(mock.finishedAt)
    val label = listOf(mockTitle(mock.number), mockSubject(mock.shape), percent, date).filter { it.isNotEmpty() }.joinToString()
    val track = MaterialTheme.colorScheme.surfaceContainerHigh
    val fill = MaterialTheme.colorScheme.tertiary

    Column(
        Modifier.mockColumn(label, if (mock.blockId != null) onOpen else null),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel(if (labeled) percent else "", strong = true)
        Box(
            Modifier
                .barBottom()
                .fillMaxWidth()
                .height(BAR_HEIGHT)
                .clip(BAR_SHAPE)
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
        ColumnLabel(if (labeled) date else "")
    }
}

@Composable
private fun RunningColumn(
    mock: ExamViewRunningMocksInner,
    onOpen: () -> Unit,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    val questions = mock.questions.toInt()
    val label =
        pluralStringResource(R.plurals.exam_mock_continue_label, questions, mockTitle(mock.number), mock.answered.toInt(), questions)

    Column(
        Modifier.mockColumn(label, onOpen),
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
        ColumnLabel(stringResource(R.string.exam_continue), strong = true, sans = true)
    }
}

@Composable
private fun NextColumn(
    date: LocalDate?,
    questions: Int,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val day = date?.let { formatPlanDate(it, LocalDate.now(), locale) }
    val count = pluralStringResource(R.plurals.exam_questions, questions, questions)
    val label = listOfNotNull(stringResource(R.string.exam_next_mock), day, count).joinToString()
    val edge = MaterialTheme.colorScheme.onSurface.copy(alpha = DASH_ALPHA)

    Column(
        Modifier.mockColumn(label, onOpen),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel("")
        Box(
            Modifier
                .barBottom()
                .fillMaxWidth()
                .height(BAR_HEIGHT)
                .dashedBorder(2.dp, edge, BAR_SHAPE),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Icon(
                painterResource(R.drawable.ic_calendar_month),
                contentDescription = null,
                modifier = Modifier.padding(bottom = 10.dp).size(16.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        ColumnLabel(day.orEmpty())
    }
}

/** The plan's later mocks, spread from the last column to the flag. */
@Composable
private fun PlannedStubs(count: Int) {
    val stub = MaterialTheme.colorScheme.surfaceContainerHigh

    BoxWithConstraints(
        Modifier
            .barBottom()
            .height(BAR_HEIGHT)
            .clearAndSetSemantics {},
    ) {
        val width = ((maxWidth - stubGap(count) * (count - 1)) / count).coerceIn(STUB_MIN_WIDTH, STUB_WIDTH)
        Row(
            Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Bottom,
        ) {
            repeat(count) {
                Box(
                    Modifier
                        .width(width)
                        .height(STUB_HEIGHT)
                        .clip(CircleShape)
                        .background(stub),
                )
            }
        }
    }
}

private fun stubGap(count: Int) = if (count > ROOMY_STUBS) 2.dp else 6.dp

private fun stubsMinWidth(count: Int) = STUB_MIN_WIDTH * count + stubGap(count) * (count - 1)

@Composable
private fun ExamFlag(
    date: LocalDate?,
    estimated: Boolean,
) {
    val locale = currentLocale()
    val today = LocalDate.now()
    val shown = date?.let { formatDate(it, locale, DateStyle.Day, today).replace('\u00A0', ' ') }
    val day = shown?.let { if (estimated) stringResource(R.string.plan_date_estimate, it) else it }
    val spoken = shown?.let { if (estimated) stringResource(R.string.plan_date_estimate_spoken, it) else it }
    val maxWidth = if (date != null && isInAnotherYear(date, today)) 96.dp else 64.dp

    Column(
        Modifier.widthIn(max = maxWidth).clearAndSetSemantics { if (spoken != null) contentDescription = spoken },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        ColumnLabel("")
        Box(Modifier.barBottom().height(BAR_HEIGHT).padding(bottom = 20.dp), contentAlignment = Alignment.BottomCenter) {
            Icon(painterResource(R.drawable.ic_flag), contentDescription = null, modifier = Modifier.size(20.dp))
        }
        if (day != null) {
            WholeWordsText(
                day,
                style = MaterialTheme.zoonkType.data.copy(fontSize = MaterialTheme.typography.labelSmall.fontSize),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        } else {
            ColumnLabel("")
        }
    }
}

private fun Modifier.mockColumn(
    label: String,
    onOpen: (() -> Unit)?,
): Modifier =
    clip(RoundedCornerShape(BAR_CORNER))
        .then(if (onOpen != null) Modifier.clickable(onClick = onOpen) else Modifier)
        .clearAndSetSemantics {
            contentDescription = label
            if (onOpen != null) role = Role.Button
        }

@Composable
private fun ColumnLabel(
    text: String,
    strong: Boolean = false,
    sans: Boolean = false,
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
    BoxWithConstraints(Modifier.height(maxOf(LABEL_HEIGHT, line)), contentAlignment = Alignment.Center) {
        val fits =
            measurer.measure(text, style.copy(fontSize = LABEL_MIN_SIZE), maxLines = 1, softWrap = false).size.width <=
                constraints.maxWidth
        Text(
            if (fits) text else "",
            color = if (strong) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
            style = style,
            maxLines = 1,
            softWrap = false,
            autoSize = TextAutoSize.StepBased(minFontSize = LABEL_MIN_SIZE, maxFontSize = style.fontSize),
        )
    }
}

/** Past this many columns their labels would touch, so only the newest keeps its words. */
private const val LABELED_COLUMNS = 4

/** Past this many stubs their gaps would take the row, so they close up. */
private const val ROOMY_STUBS = 14

/** An empty column still shows a sliver of fill, so a zero reads as taken. */
private const val LEAST_FILL = 0.04f
private const val DASH_ALPHA = 0.3f
private val BAR_HEIGHT = 96.dp
private val STUB_HEIGHT = 28.dp
private val STUB_WIDTH = 12.dp
private val STUB_MIN_WIDTH = 2.dp
private val LABEL_HEIGHT = 20.dp
private val LABEL_MIN_SIZE = 5.sp
private val COLUMN_WIDTH = 48.dp
private val MIN_COLUMN_WIDTH = 12.dp
private val COLUMN_GAP = 10.dp

private val BAR_CORNER = 8.dp
private val BAR_SHAPE = RoundedCornerShape(BAR_CORNER)
