package com.zoonk.android.feature.activities.code

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.ui.code.ProgramOutput
import com.zoonk.android.ui.code.codeFocus
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `CodeRunnerOutput`: the comparison, then what the learner changed since the run or why it stopped. A run on their
 * own input ([isForOwnInput]) is shown as it is, never against the expected output. While the working code shows
 * ([showsSolution]) everything about the learner's run keeps its room unseen.
 */
@Composable
internal fun CodeRunnerOutput(
    expected: String?,
    language: ProgramLanguage,
    run: ProgramRun?,
    isStale: Boolean,
    @StringRes staleNote: Int,
    isForOwnInput: Boolean,
    isRunning: Boolean,
    showsSolution: Boolean,
    focusedRow: Int?,
    status: String?,
    problem: RunProblem?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutputComparison(expected, run, isForOwnInput, isStale && run != null, showsSolution, focusedRow, status)
        Column(if (showsSolution) Modifier.reservesRoom() else Modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            // A run answers the note, which comes back only if the code or input changes again after it.
            val note =
                when {
                    run == null || isRunning -> null
                    isStale -> staleNote
                    isForOwnInput -> R.string.activities_code_own_input
                    else -> null
                }
            note?.let {
                Text(stringResource(it), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
            if (problem != null) RunFailure(AnnotatedString(problem.text), mine = problem.mine)
            if (run != null && !isStale && problem == null) StopNotice(language, run)
            if (run != null && run.errorOutput.isNotEmpty() && run.error?.line == null && !isStale) {
                Text(
                    run.errorOutput,
                    Modifier
                        .fadingHorizontalScroll(rememberScrollState())
                        .semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    softWrap = false,
                    style = MaterialTheme.typography.bodySmall.copy(fontFamily = GeistMono),
                )
            }
        }
    }
}

/**
 * Main's `OutputComparison`: one box headed Expected, a row for each expected line. Once a run finished on the activity's
 * input, a row it printed the same gets a check, and one it printed otherwise shows the printed line under the expected one,
 * the differing part underlined in both, with an X. What a run is doing ([status]) takes the rows' place, in their room.
 */
@Composable
private fun OutputComparison(
    expected: String?,
    run: ProgramRun?,
    isForOwnInput: Boolean,
    isStale: Boolean,
    showsSolution: Boolean,
    focusedRow: Int?,
    status: String?,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val compare = expected != null && !isForOwnInput && run?.stop == ProgramStop.Done
    val rows = outputRows(expected.orEmpty(), if (compare) run.output else null)
    val empty = run?.output?.jsTrim().isNullOrEmpty()
    val hidden = if (showsSolution) Modifier.reservesRoom() else Modifier

    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape),
    ) {
        Text(
            stringResource(if (expected == null) R.string.activities_code_output else R.string.activities_code_expected),
            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            color = colors.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
        HorizontalDivider(color = colors.outlineVariant)
        Box(Modifier.padding(horizontal = ROW_INSET).semantics { liveRegion = LiveRegionMode.Polite }) {
            Column(
                (if (status == null) Modifier else Modifier.reservesRoom()).alpha(if (isStale) STALE_ALPHA else 1f),
            ) {
                if (expected != null) {
                    rows.forEachIndexed { index, row ->
                        if (index > 0) HorizontalDivider(Modifier.padding(horizontal = ROW_INSET), color = colors.outlineVariant)
                        ComparisonRow(row, focused = focusedRow == row.number, showsSolution = showsSolution)
                    }
                }
                if (empty) {
                    Text(
                        stringResource(if (run == null) R.string.activities_code_run_to_see else R.string.activities_code_nothing_printed),
                        hidden.padding(horizontal = ROW_INSET, vertical = 6.dp),
                        color = colors.onSurfaceVariant,
                        style = outputNoteStyle(),
                    )
                }
                if (run != null && !empty && !compare) {
                    if (expected != null) HorizontalDivider(Modifier.padding(horizontal = ROW_INSET), color = colors.outlineVariant)
                    Column(hidden.padding(horizontal = ROW_INSET, vertical = 6.dp)) {
                        if (expected != null) {
                            Text(
                                stringResource(R.string.activities_code_output),
                                color = colors.onSurfaceVariant,
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                        ProgramOutput(run.output.withoutLastLineEnding())
                    }
                }
            }
            if (status != null) {
                Text(
                    status,
                    Modifier.padding(horizontal = ROW_INSET, vertical = 6.dp),
                    color = colors.onSurfaceVariant,
                    style = outputNoteStyle(),
                )
            }
        }
    }
}

/** Main's `ComparisonRow`: the expected line, its check, or the printed line under it with its X. */
@Composable
private fun ComparisonRow(
    row: OutputRow,
    focused: Boolean,
    showsSolution: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val difference = row.difference
    val printedLabel = stringResource(R.string.activities_code_output)
    Column(
        Modifier
            .fillMaxWidth()
            .then(if (focused) Modifier.codeFocus(RectangleShape) else Modifier)
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = ROW_INSET, vertical = 6.dp),
    ) {
        MarkedLine(
            text = row.expected ?: "—",
            color = if (row.expected == null) colors.onSurfaceVariant else colors.onSurface,
            underlined = difference?.expected.takeUnless { showsSolution },
            modifier = if (row.expected == null && showsSolution) Modifier.reservesRoom() else Modifier,
            mark = if (row.matches && !showsSolution) RowMark.Matches else null,
        )
        if (difference != null) {
            MarkedLine(
                text = row.output ?: "—",
                color = if (row.output == null) colors.onSurfaceVariant else colors.error,
                underlined = difference.output,
                modifier =
                    (if (showsSolution) Modifier.reservesRoom() else Modifier).semantics {
                        contentDescription = "$printedLabel, ${row.output ?: "—"}"
                    },
                mark = RowMark.Differs,
            )
        }
    }
}

private enum class RowMark { Matches, Differs }

@Composable
private fun MarkedLine(
    text: String,
    color: Color,
    underlined: IntRange?,
    modifier: Modifier,
    mark: RowMark?,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ProgramOutput(text, Modifier.weight(1f), color, underlined)
        Box(Modifier.width(MARK)) {
            if (mark != null) {
                LineMarker(MaterialTheme.zoonkType.code) {
                    Icon(
                        painterResource(if (mark == RowMark.Matches) R.drawable.ic_check else R.drawable.ic_close),
                        contentDescription =
                            stringResource(
                                if (mark ==
                                    RowMark.Matches
                                ) {
                                    R.string.activities_code_row_matches
                                } else {
                                    R.string.activities_code_row_differs
                                },
                            ),
                        modifier = Modifier.size(MARK),
                        tint = if (mark == RowMark.Matches) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.error,
                    )
                }
            }
        }
    }
}

/** Half the box's inset on each side of a row, so a hint's mark reaches past its words as main's does. */
private val ROW_INSET = 6.dp
private val MARK = 16.dp

@Composable
private fun outputNoteStyle() = MaterialTheme.typography.bodyMedium.copy(lineHeight = MaterialTheme.zoonkType.code.lineHeight)

/** Main's `StopNotice`: the error and its line, or why the run was stopped. */
@Composable
private fun StopNotice(
    language: ProgramLanguage,
    run: ProgramRun,
) {
    val error = run.error
    val message =
        when {
            run.stop == ProgramStop.Error && error != null -> {
                val syntaxHint = language.id == SandboxLanguage.Python.id && hasPythonPunctuationHint(error.message)
                error.line?.let { lineError(it, error.message, syntaxHint) } ?: runText(error.message)
            }

            run.stop == ProgramStop.Timeout -> {
                AnnotatedString(
                    language.interpreter?.timeLimitSeconds?.let { pluralStringResource(R.plurals.activities_code_stopped_after, it, it) }
                        ?: stringResource(R.string.activities_code_took_too_long),
                )
            }

            run.stop == ProgramStop.TooMuchOutput -> {
                AnnotatedString(stringResource(R.string.activities_code_too_much_output))
            }

            else -> {
                return
            }
        }
    RunFailure(message, mine = true)
}

@Composable
private fun lineError(
    line: Int,
    message: String,
    syntaxHint: Boolean,
): AnnotatedString {
    val format = if (syntaxHint) R.string.activities_code_syntax_hint else R.string.activities_code_error_line
    val (before, after) = stringResource(format, line, ERROR_SLOT).split(ERROR_SLOT, limit = 2)
    return buildAnnotatedString {
        append(before)
        append(runText(message))
        append(after)
    }
}

private const val ERROR_SLOT = "\u0000"
