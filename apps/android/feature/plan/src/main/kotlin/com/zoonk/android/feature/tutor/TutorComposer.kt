package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.composerColors
import com.zoonk.android.ui.components.composerFocusThickness
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.lineHeight
import com.zoonk.android.ui.components.sendButtonColors
import com.zoonk.android.ui.components.submitOnEnter
import com.zoonk.android.ui.theme.ZoonkRadius

@Composable
internal fun TutorComposer(
    vm: TutorViewModel,
    turns: List<TutorTurn>?,
    state: TutorConversationState,
    modifier: Modifier = Modifier,
    placeholder: String,
    focus: FocusRequester = remember { FocusRequester() },
) {
    val limit = turns?.let(state::limit)
    val lifted = limitLifted(limit)
    if (lifted) LaunchedEffect(limit) { vm.limitLifted() }

    // The notice leaves as a short break ends, so the composer, which stays, says that sending is back.
    var shortBreak by remember { mutableStateOf(false) }
    LaunchedEffect(limit, state.asking) {
        if (limit is Limit.SlowDown) {
            shortBreak = true
        } else if (limit != null || state.asking) {
            shortBreak = false
        }
    }

    // Main keeps the composer shut until the learner signs in again, sees Plus, or leaves a gone lesson.
    val resending = state.unresolvedQuestion != null
    val canAsk = turns != null && state.canAsk(turns) && !state.askFailure.blocksComposer
    val canSend = canAsk && (vm.draft.text.isNotBlank() || resending)
    // The draft is read when the key is pressed: an edit in the same frame isn't in this composition's `canSend`.
    val sendByKey = { if (canAsk && (vm.draft.text.isNotBlank() || resending)) vm.send() }

    if (shortBreak) ActivityAnnouncement(if (limit == null) stringResource(R.string.limit_try_again_now) else "")

    BoxWithConstraints(modifier) {
        val style = MaterialTheme.typography.bodyLarge
        val line = lineHeight(style)
        val textWidth = maxWidth - SEND_INSET - SEND_SIZE - TEXT_INSET * 2
        val lines = composerLines(maxHeight, line)
        val sendBottom = (maxOf(COMPOSER_HEIGHT, line + VERTICAL_INSET * 2) - SEND_SIZE) / 2
        OutlinedTextField(
            state = vm.draft,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = placeholder }
                    .focusRequester(focus)
                    .submitOnEnter(vm.draft, sendByKey),
            placeholder = {
                val width = rememberTextMeasurer(cacheSize = 1).measure(placeholder, style = style, softWrap = false).size.width
                val fits = width <= with(LocalDensity.current) { textWidth.roundToPx() }
                Text(
                    if (fits) placeholder else stringResource(R.string.feedback_topic_question),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            },
            textStyle = style,
            maxLength = MAX_QUESTION_LENGTH,
            lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = lines),
            colors = composerColors(),
            focusedBorderThickness = composerFocusThickness(),
            focusRing = false,
            shape = RoundedCornerShape(ZoonkRadius.xl),
            // Main's `min-h-11`: 44dp on one line, the send button 8dp in from the end on the last line.
            contentPadding =
                PaddingValues(
                    start = TEXT_INSET,
                    end = SEND_INSET + SEND_SIZE + TEXT_INSET,
                    top = VERTICAL_INSET,
                    bottom = VERTICAL_INSET,
                ),
            minHeight = COMPOSER_HEIGHT,
            endAction = {
                SendButton(
                    state.asking,
                    resending,
                    enabled = canSend,
                    onClick = vm::send,
                    modifier = Modifier.padding(end = SEND_INSET, bottom = sendBottom),
                )
            },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Send),
            onKeyboardAction = { sendByKey() },
        )
    }
}

internal val TutorFailure?.blocksComposer: Boolean
    get() = this == TutorFailure.SignedOut || this == TutorFailure.PlusRequired || this == TutorFailure.Gone

fun composerLines(
    height: Dp,
    line: Dp,
): Int = ((height / 4 - VERTICAL_INSET * 2) / line).toInt().coerceIn(1, MAX_LINES)

private val TEXT_INSET = 12.dp
private val VERTICAL_INSET = 10.dp

@Composable
private fun SendButton(
    asking: Boolean,
    resending: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val label = stringResource(if (resending) R.string.tutor_retry_last_question else R.string.tutor_send)

    // Main's small square send button, ink like the page's main action; Material's 48dp target stays around it.
    FilledIconButton(
        onClick = onClick,
        enabled = enabled,
        busy = asking,
        modifier = modifier.size(SEND_SIZE),
        shape = RoundedCornerShape(ZoonkRadius.lg),
        colors = sendButtonColors(),
    ) {
        Icon(
            painterResource(if (resending) R.drawable.ic_refresh else R.drawable.ic_arrow_upward),
            contentDescription = label,
            Modifier.size(SEND_ICON),
        )
    }
}

private val COMPOSER_HEIGHT = 44.dp
private val SEND_INSET = 8.dp
private val SEND_SIZE = 30.dp
private val SEND_ICON = 16.dp
private const val MAX_QUESTION_LENGTH = 2000
private const val MAX_LINES = 5
