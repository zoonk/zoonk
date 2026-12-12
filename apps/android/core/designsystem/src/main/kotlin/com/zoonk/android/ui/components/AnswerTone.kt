package com.zoonk.android.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.zoonk

/** A guess never counts (a lesson's "Guess first"), so it isn't a mistake. */
enum class AnswerResult { Guess, Right, Wrong }

@Immutable
data class AnswerTone(
    val border: BorderStroke,
    val container: Color,
    /** The words stay in the text color whatever the result. */
    val contentColor: Color,
)

/**
 * A pick is ink and checking turns it blue or pink-red, so a pick never looks right before it's
 * checked. Color is never the only cue: a checked piece shows its verdict mark.
 */
@Composable
fun answerTone(
    picked: Boolean,
    result: AnswerResult?,
): AnswerTone {
    val colors = MaterialTheme.colorScheme
    val (border, container) =
        when {
            result == AnswerResult.Right -> BorderStroke(CHECKED, colors.tertiary) to colors.tertiaryContainer
            result == AnswerResult.Wrong -> BorderStroke(CHECKED, MaterialTheme.zoonk.destructive) to colors.errorContainer
            result == AnswerResult.Guess -> BorderStroke(CHECKED, colors.onSurfaceVariant) to Color.Transparent
            picked -> pickedBorder() to MaterialTheme.zoonk.selectedTint
            else -> BorderStroke(1.dp, colors.outline) to Color.Transparent
        }

    return AnswerTone(border = border, container = container, contentColor = colors.onSurface)
}

/**
 * Main's pick: the soft fill takes the line's place, so a pick is a quiet tile with its own mark. The line comes
 * back only when the device asks for more contrast.
 */
@Composable
fun pickedBorder(): BorderStroke = BorderStroke(1.dp, pickedBorderColor())

@Composable
fun pickedBorderColor(): Color = if (LocalMoreContrast.current) MaterialTheme.colorScheme.outline else Color.Transparent

private val CHECKED = 1.5.dp
