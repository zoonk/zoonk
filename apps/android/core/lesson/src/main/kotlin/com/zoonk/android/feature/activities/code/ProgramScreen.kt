package com.zoonk.android.feature.activities.code

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityBox
import com.zoonk.android.feature.activities.ActivityResultMark
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.ui.code.ProgramOutput
import com.zoonk.android.ui.components.AnswerDiffKind.Right
import com.zoonk.android.ui.components.AnswerDiffKind.Wrong
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlin.math.PI

/** A line of the program's screen: what a run printed there, and what the exercise asks for. */
internal data class ScreenLine(
    val expected: String?,
    val printed: String?,
)

private val LINE_END = Regex("\r\n|[\r\n]")

private fun printedLines(output: String): List<String> =
    output.withoutLastLineEnding().let { if (it.isEmpty()) emptyList() else it.split(LINE_END) }

/** [expected] is null where the program has nothing to match, and [output] until it has run. */
internal fun screenLines(
    expected: String?,
    output: String?,
): List<ScreenLine> {
    val wanted = expected?.let { printedLines(normalizeProgramOutput(it)) }.orEmpty()
    val printed = output?.let { printedLines(if (expected == null) it else normalizeProgramOutput(it)) }.orEmpty()
    return List(maxOf(wanted.size, printed.size)) { ScreenLine(wanted.getOrNull(it), printed.getOrNull(it)) }
}

private const val LINE_MILLIS = 160L
private const val PRINT_MILLIS = 1_000L

/** Printed lines land one after another, all within a second. */
private fun printPace(count: Int): Long = if (count == 0) 0 else minOf(LINE_MILLIS, PRINT_MILLIS / count)

internal fun printTime(output: String): Long = printedLines(output).size.let { it * printPace(it) }

/**
 * Main's `ProgramScreen`: what a program shows, in one place. The lines it has to print wait there, and a run's own lines land on
 * them, one after another. A line that came out different keeps the one it should be under it. With nothing to match ([isGoal]
 * false), it only shows what was printed, in the [room] it holds from the start. What a run is doing takes its place while it takes
 * long enough to notice ([status]).
 */
@Composable
internal fun ProgramScreen(
    lines: List<ScreenLine>,
    isGoal: Boolean,
    isJudged: Boolean,
    isPrinting: Boolean,
    room: Int,
    status: String?,
) {
    val colors = MaterialTheme.colorScheme
    val style = MaterialTheme.zoonkType.code
    val still = animationsOff()
    val landed by produceState(if (isPrinting && !still) 1 else lines.size, isPrinting, lines.size) {
        if (isPrinting && !still) {
            value = 1
            while (value < lines.size) {
                delay(printPace(lines.size))
                value += 1
            }
        }
        value = lines.size
    }

    ActivityBox(color = colors.onSurface.copy(alpha = SCREEN_TINT).compositeOver(colors.surface)) {
        if (isGoal) {
            val hasRun = lines.any { it.printed != null }
            Text(
                stringResource(if (hasRun) R.string.activities_code_it_printed else R.string.activities_code_it_should_print),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium,
            )
        }
        Box(Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }) {
            ProvideLayoutDirection(LayoutDirection.Ltr) {
                val rows = with(LocalDensity.current) { (style.lineHeight * room).toDp() }
                Column(Modifier.fillMaxWidth().heightIn(min = rows).then(if (status == null) Modifier else Modifier.reservesRoom())) {
                    lines.forEachIndexed { index, line -> ScreenRow(line, isGoal, isJudged, isShown = index < landed) }
                }
            }
            status?.let { Text(it, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

private enum class LineMark { Right, Waiting, Wrong }

@Composable
private fun ScreenRow(
    line: ScreenLine,
    isGoal: Boolean,
    isJudged: Boolean,
    isShown: Boolean,
) {
    val isRight = line.printed == line.expected
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val alpha by animateFloatAsState(if (isShown) 1f else 0f, tween(ZoonkMotion.QUICK_MILLIS), label = "printed")
    line.printed?.let { printed ->
        val mark = if (isRight) LineMark.Right else LineMark.Wrong
        MarkedLine(mark.takeIf { isGoal && isJudged }, isGoal) { ProgramOutput(printed.ifEmpty { BLANK }, Modifier.alpha(alpha)) }
    }
    if (line.expected != null && (line.printed == null || (isJudged && !isRight))) {
        val label = stringResource(R.string.activities_code_expected)
        MarkedLine(LineMark.Waiting, isGoal) {
            ProgramOutput(
                line.expected.ifEmpty { BLANK },
                Modifier.semantics { contentDescription = "$label ${line.expected}" },
                color = muted,
            )
        }
    }
}

@Composable
private fun MarkedLine(
    mark: LineMark?,
    isGoal: Boolean,
    text: @Composable () -> Unit,
) {
    val verdict =
        when (mark) {
            LineMark.Right -> stringResource(R.string.questions_mark_correct)
            LineMark.Wrong -> stringResource(R.string.questions_mark_wrong)
            else -> null
        }
    Row(
        Modifier.semantics(mergeDescendants = true) { verdict?.let { stateDescription = it } },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (isGoal) {
            LineMarker(MaterialTheme.zoonkType.code) { Box(Modifier.width(MARK), contentAlignment = Alignment.Center) { Mark(mark) } }
        }
        text()
    }
}

@Composable
private fun Mark(mark: LineMark?) {
    val colors = MaterialTheme.colorScheme
    when (mark) {
        LineMark.Right -> {
            ActivityResultMark(AnswerResult.Right)
        }

        LineMark.Wrong -> {
            ActivityResultMark(AnswerResult.Wrong)
        }

        LineMark.Waiting -> {
            val ink = colors.onSurfaceVariant.copy(alpha = WAITING_ALPHA)
            Box(
                Modifier.size(WAITING).drawBehind {
                    val dash = size.width * PI.toFloat() / (DASHES * 2)
                    drawCircle(ink, style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash))))
                },
            )
        }

        null -> {}
    }
}

/** Holds an empty line's room. */
private const val BLANK = "\u200B"
private const val SCREEN_TINT = 0.06f
private const val WAITING_ALPHA = 0.6f
private const val DASHES = 8
private val MARK = 16.dp
private val WAITING = 10.dp
