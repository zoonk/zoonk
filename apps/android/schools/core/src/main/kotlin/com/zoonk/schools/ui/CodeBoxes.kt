package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlinx.coroutines.flow.filter

/** What a code is written with. A class's, a card's: nothing that reads as something else on a board, and no vowels. */
enum class CodeKind {
    /** The six digits we send. */
    Digits,

    /** `K7M-2QP`, on a board or a card. */
    Letters,
}

const val CODE_LENGTH = 6

private const val CODE_LETTERS = "2345679BCDFGHJKMNPQRTVWXY"

/** What people type for a letter that isn't there. */
private val MISREAD = mapOf('8' to 'B', 'S' to '5', 'Z' to '2')

/** A code as someone typed or pasted it: any case, with or without its dash. */
fun readTypedCode(
    typed: String,
    kind: CodeKind,
): String =
    when (kind) {
        CodeKind.Digits -> {
            typed.filter { it in '0'..'9' }
        }

        CodeKind.Letters -> {
            typed
                .uppercase()
                .map { MISREAD[it] ?: it }
                .filter { it in CODE_LETTERS }
                .joinToString("")
        }
    }.take(CODE_LENGTH)

/** The boxes, and what was wrong with the last code. */
@Composable
fun CodeEntry(
    code: TextFieldState,
    kind: CodeKind,
    label: String,
    problem: String?,
    busy: Boolean,
    onFull: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        CodeBoxes(code, kind, label, onFull, problem = problem, busy = busy)
        // Its room is there before it is, so nothing under it moves.
        Box(Modifier.heightIn(min = 20.dp)) { problem?.let { ProblemLine(it) } }
    }
}

@Composable
fun ProblemLine(words: String) {
    Text(
        words,
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/**
 * A short code as one box for each character, sent by itself with the last one ([onFull]). It's one field: TalkBack and the
 * keyboard's own suggestion of a code just received see a field like any other.
 */
@Composable
private fun CodeBoxes(
    state: TextFieldState,
    kind: CodeKind,
    label: String,
    onFull: (String) -> Unit,
    modifier: Modifier = Modifier,
    problem: String? = null,
    busy: Boolean = false,
) {
    val focus = remember { FocusRequester() }
    var isFocused by remember { mutableStateOf(false) }
    val full by rememberUpdatedState(onFull)
    val code = state.text.toString()

    LaunchedEffect(state) {
        snapshotFlow { state.text.toString() }.filter { it.length == CODE_LENGTH }.collect { full(it) }
    }
    LaunchedEffect(kind) { if (kind == CodeKind.Digits) focus.requestFocus() }

    BasicTextField(
        state = state,
        modifier =
            modifier
                .fillMaxWidth()
                .widthIn(max = 420.dp)
                .focusRequester(focus)
                .onFocusChanged { isFocused = it.isFocused }
                .semantics {
                    contentDescription = label
                    if (kind == CodeKind.Digits) contentType = ContentType.SmsOtpCode
                    if (problem != null) error(problem)
                },
        readOnly = busy,
        inputTransformation =
            InputTransformation {
                val read = readTypedCode(asCharSequence().toString(), kind)
                if (read != asCharSequence().toString()) replace(0, length, read)
            },
        textStyle = MaterialTheme.typography.titleLarge.copy(color = Color.Transparent),
        keyboardOptions =
            KeyboardOptions(
                capitalization = KeyboardCapitalization.Characters,
                autoCorrectEnabled = false,
                keyboardType = if (kind == CodeKind.Digits) KeyboardType.NumberPassword else KeyboardType.Ascii,
                imeAction = ImeAction.Done,
            ),
        lineLimits = TextFieldLineLimits.SingleLine,
        cursorBrush = SolidColor(Color.Transparent),
        decorator = {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                repeat(CODE_LENGTH) { index ->
                    if (kind == CodeKind.Letters && index == CODE_LENGTH / 2) Dash()
                    CodeBox(
                        character = code.getOrNull(index),
                        isNext = isFocused && !busy && index == code.length.coerceAtMost(CODE_LENGTH - 1),
                        isWrong = problem != null,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        },
    )
}

@Composable
private fun Dash() {
    Box(Modifier.width(12.dp).height(2.dp).background(MaterialTheme.colorScheme.outline, CircleShape))
}

@Composable
private fun CodeBox(
    character: Char?,
    isNext: Boolean,
    isWrong: Boolean,
    modifier: Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    val (edge, ink) =
        when {
            isNext && !isWrong -> 2.dp to colors.onSurface
            isWrong -> (if (isNext) 2.dp else 1.dp) to colors.error
            else -> 1.dp to colors.outlineVariant
        }
    Box(
        modifier.heightIn(min = 56.dp).border(edge, ink, shape),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            character?.toString().orEmpty(),
            color = colors.onSurface,
            style = MaterialTheme.typography.titleLarge,
            textAlign = TextAlign.Center,
        )
    }
}
