package com.zoonk.android.ui.components

import android.net.Uri
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.content.MediaType
import androidx.compose.foundation.content.ReceiveContentListener
import androidx.compose.foundation.content.TransferableContent
import androidx.compose.foundation.content.consume
import androidx.compose.foundation.content.contentReceiver
import androidx.compose.foundation.content.hasMediaType
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldBuffer
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.PASTE_AS_MATERIAL_LENGTH
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.pastedMaterial
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.forEditing
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.flow.collectLatest

/**
 * Main's paste rule on what a keyboard commits at once, such as its clipboard suggestion: a lone link or a long text
 * goes to [take] instead of the words, unless it says no. A keyboard also commits each word it completes, which is
 * typing, so a short single word past the limit stays typing and is fitted. The paste menu and Ctrl+V reach
 * [MaterialReceiver] first, which knows they're pastes.
 */
private class PasteAsMaterial(
    private val take: () -> ((PastedMaterial) -> Boolean)?,
) : InputTransformation {
    override fun TextFieldBuffer.transformInput() {
        val onPaste = take() ?: return
        if (changes.changeCount != 1) return
        val range = changes.getRange(0)
        val inserted = asCharSequence().subSequence(range.start, range.end).toString()
        val material = pastedMaterial(inserted, changes.getOriginalRange(0).length, originalText.length)
        val word = inserted.length < PASTE_AS_MATERIAL_LENGTH && inserted.trim().none(Char::isWhitespace)
        if (material == PastedMaterial.Inline || (material is PastedMaterial.Text && word)) return
        if (onPaste(material)) revertAllChanges()
    }
}

/**
 * Main's goal box. [hiddenLabel] shows no label and is what TalkBack reads instead. A paste that [onPasteMaterial]
 * accepts becomes material instead of words. [pinSubmit] gets the submit button for the page's bar. Submitting with
 * nothing typed focuses the words unless [canSubmitEmpty].
 */
@Composable
@Suppress("MainActionInPage") // The box's own send.
fun GoalBox(
    state: TextFieldState,
    onSubmit: (String) -> Unit,
    modifier: Modifier = Modifier,
    note: String? = null,
    canSubmitEmpty: Boolean = false,
    isSubmitting: Boolean = false,
    focusRequester: FocusRequester = remember { FocusRequester() },
    leading: (@Composable () -> Unit)? = null,
    placeholder: String? = null,
    hiddenLabel: String? = null,
    pinSubmit: (@Composable (button: @Composable (Modifier) -> Unit) -> Unit)? = null,
    attachments: (@Composable () -> Unit)? = null,
    onPasteMaterial: ((PastedMaterial) -> Boolean)? = null,
    onReceiveFiles: ((List<Uri>) -> Unit)? = null,
    submitLabel: String? = null,
    showsWords: Boolean = true,
    buttonBeside: Boolean = hiddenLabel != null,
    wordsStyle: TextStyle? = null,
    action: (@Composable (submit: () -> Unit) -> Unit)? = null,
    maxLength: Int = MAX_GOAL_LENGTH,
    label: String? = null,
    maxLines: Int = 8,
) {
    val moveFocus = rememberMoveFocus()
    var hadWords by remember(state) { mutableStateOf(showsWords) }
    LaunchedEffect(showsWords) {
        if (hadWords != showsWords) moveFocus(focusRequester)
        hadWords = showsWords
    }

    val value = state.text.toString()
    val submit: () -> Unit = {
        val goal = state.text.trim().toString()

        when {
            isSubmitting -> {}

            goal.isNotEmpty() || canSubmitEmpty -> {
                onSubmit(goal)
            }

            else -> {
                focusRequester.requestFocus()
            }
        }
    }

    val label = hiddenLabel ?: label ?: stringResource(R.string.goal_box_label)
    val colors = MaterialTheme.colorScheme
    val words = (wordsStyle ?: MaterialTheme.zoonkType.lead.copy(lineHeight = GOAL_LINE_HEIGHT)).copy(color = colors.onSurface)
    val input = rememberMaterialInput(state, isSubmitting, maxLength, onPasteMaterial, onReceiveFiles)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        GoalPanel(input.focused, Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().padding(16.dp)) {
                val textField: @Composable () -> Unit = {
                    MaterialWords(input, submit, label, words, maxLines, focusRequester) { field ->
                        Box(Modifier.heightIn(min = 44.dp).padding(vertical = WORDS_PADDING)) {
                            if (value.isEmpty()) {
                                val hint = placeholder ?: stringResource(R.string.goal_box_placeholder)
                                ReadingText(
                                    AnnotatedString(hint),
                                    color = colors.onSurfaceVariant,
                                    style = words,
                                    maxLines = if (buttonBeside) 1 else Int.MAX_VALUE,
                                )
                            }
                            // Build my plan, at the end of the words, ends with the field: the number centers on it.
                            val row = if (hiddenLabel == null) 0.dp else largeButtonHeight() - WORDS_PADDING * 2
                            CharactersLeftBeside(
                                input.left,
                                singleLine = false,
                                lineStyle = words,
                                row = row,
                                words = { EditorViewport(input.scroll, words.lineHeight, field) },
                            )
                        }
                    }
                }

                val submitButton: @Composable (Modifier) -> Unit = { width ->
                    val buttonModifier = if (showsWords) width else width.focusMoveTarget(focusRequester)
                    if (action != null) {
                        Box(buttonModifier) { action(submit) }
                    } else {
                        // As main's, it's pressable at rest: with nothing typed, pressing it puts the cursor in the words.
                        val text: @Composable RowScope.() -> Unit = { Text(submitLabel ?: stringResource(R.string.goal_box_submit)) }
                        Button(submit, buttonModifier, busy = isSubmitting, size = ButtonSize.Large, content = text)
                    }
                }
                val controls: @Composable () -> Unit = {
                    val below = !buttonBeside && !LocalControlsBesideWords.current
                    // Leave room for the 48dp tap targets of the label above and the button beside the paperclip.
                    val gap = if (below && attachments == null) 4.dp else 0.dp
                    val row = if (leading == null) Modifier else Modifier.padding(top = gap).height(IntrinsicSize.Min)
                    Row(row, verticalAlignment = Alignment.CenterVertically) {
                        if (leading != null) {
                            CompositionLocalProvider(LocalContentColor provides colors.onSurfaceVariant) { leading() }
                            if (pinSubmit == null) Spacer(Modifier.size(4.dp))
                        }
                        if (!buttonBeside) Spacer(Modifier.weight(1f))
                        if (pinSubmit == null) submitButton(Modifier)
                    }
                }
                pinSubmit?.invoke(submitButton)

                if (!buttonBeside) {
                    val wordsLine: (@Composable () -> Unit)? =
                        if (!showsWords) {
                            null
                        } else {
                            {
                                LabelBeside(
                                    label = {
                                        // Keep the field and its focus when a paste hides the lead.
                                        if (hiddenLabel != null) {
                                            Spacer(Modifier)
                                        } else {
                                            Text(
                                                "$label ",
                                                Modifier
                                                    .clearAndSetSemantics {}
                                                    .clickable(
                                                        interactionSource = null,
                                                        indication = null,
                                                    ) { focusRequester.requestFocus() }
                                                    .padding(vertical = WORDS_PADDING),
                                                style = words.copy(fontWeight = FontWeight.Medium),
                                            )
                                        }
                                    },
                                    field = textField,
                                )
                            }
                        }
                    ControlsAtEndWhenWide(
                        words = wordsLine,
                        buttonUnder = pinSubmit == null,
                        attachments = attachments,
                        controls = controls,
                    )
                } else {
                    ActionBeside(
                        field = textField,
                        action = controls,
                        modifier = Modifier.padding(start = 10.dp),
                    )
                }
            }
        }

        note?.let {
            Text(
                it,
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** What a field that takes material beside its words keeps while it's drawn. */
private class MaterialInput(
    val state: TextFieldState,
    val busy: Boolean,
    val left: Int?,
    val scroll: ScrollState,
    val interaction: MutableInteractionSource,
    val focused: Boolean,
    val transformation: InputTransformation,
    val receiver: MaterialReceiver,
)

@Composable
private fun rememberMaterialInput(
    state: TextFieldState,
    busy: Boolean,
    maxLength: Int,
    onPasteMaterial: ((PastedMaterial) -> Boolean)?,
    onReceiveFiles: ((List<Uri>) -> Unit)?,
): MaterialInput {
    HoldsTypedWords(state, !busy)
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val paste by rememberUpdatedState(onPasteMaterial.takeUnless { busy })
    val files by rememberUpdatedState(onReceiveFiles.takeUnless { busy })
    return MaterialInput(
        state = state,
        busy = busy,
        left = rememberCharactersLeft(state, maxLength),
        scroll = rememberScrollState(),
        interaction = interaction,
        focused = focused,
        transformation = remember(maxLength) { PasteAsMaterial { paste }.then(InputTransformation.fitTo(maxLength)) },
        receiver = remember(state) { MaterialReceiver(state, { paste }, { files }) },
    )
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MaterialWords(
    input: MaterialInput,
    onSubmit: () -> Unit,
    label: String,
    style: TextStyle,
    maxLines: Int,
    focusRequester: FocusRequester,
    decorator: @Composable (field: @Composable () -> Unit) -> Unit,
) = BasicTextField(
    state = input.state,
    inputTransformation = input.transformation,
    modifier =
        Modifier
            .fillMaxWidth()
            .contentReceiver(input.receiver)
            .focusRequester(focusRequester)
            .submitOnEnter(input.state, onSubmit)
            .semantics {
                contentDescription = label
            }.charactersLeftSemantics(input.left)
            .editorScrollSign(input.scroll),
    readOnly = input.busy,
    textStyle = style.forEditing(),
    cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Go),
    onKeyboardAction = { onSubmit() },
    scrollState = input.scroll,
    lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = maxLines),
    interactionSource = input.interaction,
    decorator = { field -> decorator(field) },
)

/**
 * Main's `FinderField`: one field that finds as someone types and asks with the same words. [leading] is the paperclip,
 * and [submitLabel]'s button shows once there's something to send ([canSubmit]): under the field, or at the end of its
 * line where there's room ([buttonBeside]).
 */
@Composable
@Suppress("MainActionInPage") // The field's own send.
fun FinderField(
    state: TextFieldState,
    onSubmit: (String) -> Unit,
    placeholder: String,
    submitLabel: String,
    canSubmit: Boolean,
    isSubmitting: Boolean,
    buttonBeside: Boolean,
    modifier: Modifier = Modifier,
    focusRequester: FocusRequester = remember { FocusRequester() },
    leading: (@Composable () -> Unit)? = null,
    attachments: (@Composable () -> Unit)? = null,
    onPasteMaterial: ((PastedMaterial) -> Boolean)? = null,
    onReceiveFiles: ((List<Uri>) -> Unit)? = null,
    maxLength: Int = MAX_GOAL_LENGTH,
) {
    val colors = MaterialTheme.colorScheme
    val words = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface)
    val input = rememberMaterialInput(state, isSubmitting, maxLength, onPasteMaterial, onReceiveFiles)
    val submit = { if (canSubmit && !isSubmitting) onSubmit(state.text.trim().toString()) }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        GoalPanel(input.focused, Modifier.fillMaxWidth()) {
            Column {
                Row(Modifier.heightIn(min = FINDER_HEIGHT).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    MarkIcon(R.drawable.ic_search, size = 20.dp, tint = colors.onSurfaceVariant)
                    Box(Modifier.weight(1f).padding(horizontal = 8.dp, vertical = WORDS_PADDING)) {
                        MaterialWords(input, submit, placeholder, words, FINDER_LINES, focusRequester) { field ->
                            Box(contentAlignment = Alignment.CenterStart) {
                                if (state.text.isEmpty()) {
                                    Text(
                                        placeholder,
                                        color = colors.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        style = words,
                                    )
                                }
                                CharactersLeftBeside(input.left, singleLine = false, lineStyle = words, words = {
                                    EditorViewport(input.scroll, words.lineHeight, field)
                                })
                            }
                        }
                    }
                    leading?.let {
                        CompositionLocalProvider(
                            LocalContentColor provides colors.onSurfaceVariant,
                            LocalControlsBesideWords provides true,
                        ) { it() }
                    }
                    if (buttonBeside && canSubmit) {
                        Button(
                            submit,
                            Modifier.padding(end = PANEL_ROOM),
                            busy = isSubmitting,
                            size = ButtonSize.Small,
                        ) { Text(submitLabel) }
                    }
                }
                attachments?.let { Box(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp)) { it() } }
            }
        }
        if (!buttonBeside && canSubmit) {
            Button(submit, Modifier.fillMaxWidth(), busy = isSubmitting, size = ButtonSize.Large) { Text(submitLabel) }
        }
    }
}

/**
 * What's pasted, dropped or sent by the keyboard before any of it reaches the words. Pictures go to [files] as material.
 * Text pasted from the clipboard or dropped is classified whole, against the words it would replace, before the
 * limit fits anything: a long text or a lone link goes to [paste], so a paste is never cut at the limit.
 */
@OptIn(ExperimentalFoundationApi::class)
private class MaterialReceiver(
    private val state: TextFieldState,
    private val paste: () -> ((PastedMaterial) -> Boolean)?,
    private val files: () -> ((List<Uri>) -> Unit)?,
) : ReceiveContentListener {
    override fun onReceive(transferableContent: TransferableContent): TransferableContent? {
        val rest = takePictures(transferableContent) ?: return null
        val onPaste = paste() ?: return rest
        val source = rest.source
        if (source != TransferableContent.Source.Clipboard && source != TransferableContent.Source.DragAndDrop) return rest
        val clip = rest.clipEntry.clipData
        val text = (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).text }.joinToString("\n").ifEmpty { return rest }
        val replaced = if (source == TransferableContent.Source.Clipboard) state.selection.length else 0
        val material = pastedMaterial(text, replaced, state.text.length)
        return if (material != PastedMaterial.Inline && onPaste(material)) null else rest
    }

    private fun takePictures(content: TransferableContent): TransferableContent? {
        val onFiles = files() ?: return content
        if (!content.hasMediaType(MediaType.Image)) return content
        val pictures = mutableListOf<Uri>()
        val rest = content.consume { item -> item.uri?.also(pictures::add) != null }
        if (pictures.isNotEmpty()) onFiles(pictures)
        return rest
    }
}

/**
 * Main's goal panel (`GOAL_PANEL_CLASS`): `card` inside an `input` line with `rounded-xl` corners; while [focused],
 * the line in ink with main's focus ring outside it. The goal box draws it, and so does a question about material.
 */
@Composable
fun GoalPanel(
    focused: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Box(
        modifier
            .ringInView(whole = true)
            .then(if (focused) Modifier.focusRing(shape, colors.primary) else Modifier)
            .background(colors.surfaceContainerLow, shape)
            .border(1.dp, if (focused) colors.primary else colors.outline, shape),
    ) { content() }
}

/**
 * Main's question box, named [label] for TalkBack only. While the words have focus, the whole panel comes back into
 * view when something moves it without moving their caret, such as an answer landing above it.
 */
@Composable
fun QuestionPanel(
    state: TextFieldState,
    onAsk: () -> Unit,
    isAsking: Boolean,
    label: String,
    placeholder: String,
    askLabel: String,
    maxLength: Int,
    modifier: Modifier = Modifier,
) {
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    HoldsTypedWords(state, !isAsking)
    val left = rememberCharactersLeft(state, maxLength)
    val scroll = rememberScrollState()
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    val inView = remember { BringIntoViewRequester() }
    var placedAt by remember { mutableFloatStateOf(0f) }
    val keyboard = WindowInsets.ime
    val density = LocalDensity.current
    LaunchedEffect(focused, placedAt) {
        if (focused) {
            snapshotFlow { keyboard.getBottom(density) }.collectLatest {
                withFrameNanos {}
                inView.bringIntoView()
            }
        }
    }
    val colors = MaterialTheme.colorScheme
    val words = MaterialTheme.typography.bodyLarge.copy(color = colors.onSurface)
    val sendSize = largeButtonHeight()

    GoalPanel(focused, modifier.fillMaxWidth().onPlaced { placedAt = it.positionInParent().y }) {
        BasicTextField(
            state = state,
            inputTransformation = InputTransformation.fitTo(maxLength),
            modifier =
                Modifier
                    .fillMaxWidth()
                    .bringIntoViewRequester(inView)
                    .focusRequester(focus)
                    .submitOnEnter(state, onAsk)
                    .semantics { contentDescription = label }
                    .charactersLeftSemantics(left)
                    .editorScrollSign(scroll),
            textStyle = words.forEditing(),
            cursorBrush = SolidColor(colors.primary),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Send),
            onKeyboardAction = { onAsk() },
            scrollState = scroll,
            lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = QUESTION_LINES),
            interactionSource = interaction,
            decorator = { field ->
                Row(
                    Modifier.padding(start = 16.dp, top = PANEL_ROOM, end = PANEL_ROOM, bottom = PANEL_ROOM),
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(Modifier.weight(1f).heightIn(min = sendSize), contentAlignment = Alignment.CenterStart) {
                        if (state.text.isEmpty()) ReadingText(placeholder, color = colors.onSurfaceVariant, style = words)
                        CharactersLeftBeside(left, singleLine = false, lineStyle = words, row = sendSize, words = {
                            EditorViewport(scroll, words.lineHeight, field)
                        })
                    }
                    FilledIconButton(
                        busy = isAsking,
                        onClick = onAsk,
                        enabled = state.text.isNotBlank(),
                        modifier = Modifier.size(sendSize),
                        colors = sendButtonColors(),
                    ) {
                        Icon(painterResource(R.drawable.ic_arrow_upward), contentDescription = askLabel, Modifier.size(20.dp))
                    }
                }
            },
        )
    }
}

/**
 * "I want to" before the words, as main's box reads; over them once it would take more than
 * [INLINE_LABEL_SHARE] of the line (a large font, a long label), so the words keep room to wrap.
 */
@Composable
private fun LabelBeside(
    label: @Composable () -> Unit,
    field: @Composable () -> Unit,
) {
    Layout(contents = listOf(label, field)) { (labels, fields), constraints ->
        val width = constraints.maxWidth
        val labelPlaceable = labels.first().measure(constraints.copy(minWidth = 0, minHeight = 0))
        val beside = labelPlaceable.width <= width * INLINE_LABEL_SHARE
        val fieldWidth = if (beside) width - labelPlaceable.width else width
        val fieldPlaceable = fields.first().measure(constraints.copy(minWidth = fieldWidth, maxWidth = fieldWidth, minHeight = 0))
        // Stacked, the field's own top padding is the gap under the label.
        val fieldTop = if (beside) 0 else labelPlaceable.height - WORDS_PADDING.roundToPx()

        layout(width, maxOf(labelPlaceable.height, fieldTop + fieldPlaceable.height)) {
            labelPlaceable.placeRelative(0, 0)
            fieldPlaceable.placeRelative(if (beside) labelPlaceable.width else 0, fieldTop)
        }
    }
}

/** True while a goal box's controls sit at the end of its words' line, so they drop their start edge, as main's do. */
val LocalControlsBesideWords = compositionLocalOf { false }

/** [buttonUnder] lifts the words, so they sit as far from the panel's top as the button does from its bottom. */
@Composable
private fun ControlsAtEndWhenWide(
    words: (@Composable () -> Unit)?,
    buttonUnder: Boolean,
    attachments: (@Composable () -> Unit)?,
    controls: @Composable () -> Unit,
) = BoxWithConstraints {
    // The same composition either way, so crossing the width only moves the controls.
    val wide = words != null && maxWidth >= WIDE_BOX
    val lift = if (buttonUnder && !wide) WORDS_PADDING else 0.dp
    // The gap under the material is for the controls' row under it; beside the words, the panel's own room ends it.
    val spaced: (@Composable () -> Unit)? =
        attachments?.let { { Box(Modifier.padding(top = 4.dp, bottom = if (wide) 0.dp else 8.dp)) { it() } } }
    CompositionLocalProvider(LocalControlsBesideWords provides wide) {
        ControlsLayout(wide, lift, words, spaced, controls)
    }
}

@Composable
private fun ControlsLayout(
    wide: Boolean,
    lift: Dp,
    words: (@Composable () -> Unit)?,
    attachments: (@Composable () -> Unit)?,
    controls: @Composable () -> Unit,
) {
    Layout(contents = listOf(words ?: {}, attachments ?: {}, controls)) { (wordsParts, attachmentParts, controlParts), constraints ->
        val width = constraints.maxWidth
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        // Unbounded, the controls' row is as wide as what's in it; bounded, its spacer pushes Build my plan to the end.
        val controlsPlaceable =
            controlParts
                .first()
                .measure(if (wide) Constraints(maxHeight = constraints.maxHeight) else loose.copy(minWidth = width))
        val beside = if (wide && controlsPlaceable.width > 0) controlsPlaceable.width + LABEL_GAP.roundToPx() else 0
        val wordsWidth = width - beside
        val wordsPlaceable = wordsParts.firstOrNull()?.measure(loose.copy(minWidth = wordsWidth, maxWidth = wordsWidth))
        val attachmentsPlaceable = attachmentParts.firstOrNull()?.measure(loose.copy(maxWidth = width))
        val rise = if (wordsPlaceable == null) 0 else lift.roundToPx()
        val wordsHeight = (wordsPlaceable?.height ?: 0) - rise
        val lineHeight = if (wide) maxOf(wordsHeight, controlsPlaceable.height) else wordsHeight
        val attachmentsHeight = attachmentsPlaceable?.height ?: 0
        val height = lineHeight + attachmentsHeight + if (wide) 0 else controlsPlaceable.height

        layout(width, height) {
            wordsPlaceable?.placeRelative(0, -rise)
            attachmentsPlaceable?.placeRelative(0, lineHeight)
            if (wide) {
                controlsPlaceable.placeRelative(width - controlsPlaceable.width, (lineHeight - controlsPlaceable.height) / 2)
            } else {
                controlsPlaceable.placeRelative(0, lineHeight + attachmentsHeight)
            }
        }
    }
}

/**
 * The buddy box's Build my plan at the end of the words' line, level with their last line, as main's; under them
 * at the end once it would take more than [ACTION_SHARE] of the line (a large font, a narrow window, a long
 * translation), so the words keep room to wrap.
 */
@Composable
private fun ActionBeside(
    field: @Composable () -> Unit,
    action: @Composable () -> Unit,
    modifier: Modifier = Modifier,
) {
    Layout(contents = listOf(field, action), modifier = modifier) { (fields, actions), constraints ->
        val width = constraints.maxWidth
        val gap = LABEL_GAP.roundToPx()
        val actionPlaceable = actions.first().measure(constraints.copy(minWidth = 0, minHeight = 0))
        val beside = actionPlaceable.width + gap <= width * ACTION_SHARE
        val fieldWidth = if (beside) width - actionPlaceable.width - gap else width - WORDS_END.roundToPx()
        val fieldPlaceable = fields.first().measure(constraints.copy(minWidth = fieldWidth, maxWidth = fieldWidth, minHeight = 0))
        val height = if (beside) maxOf(fieldPlaceable.height, actionPlaceable.height) else fieldPlaceable.height + actionPlaceable.height

        layout(width, height) {
            fieldPlaceable.placeRelative(0, if (beside) height - fieldPlaceable.height else 0)
            actionPlaceable.placeRelative(width - actionPlaceable.width, height - actionPlaceable.height)
        }
    }
}

/** How long a quick explanation takes to read, wherever one is offered. */
const val QUICK_EXPLANATION_MINUTES = 5

/** Main's `text-[17px] leading-6 py-2.5`: one line of words is 44dp. */
private val GOAL_LINE_HEIGHT = 24.sp
private val WORDS_PADDING = 10.dp
private val PANEL_ROOM = 6.dp
private const val QUESTION_LINES = 6
private const val FINDER_LINES = 4

/** A field's height, as Material's own text field and this app's others. */
private val FINDER_HEIGHT = 48.dp
private val LABEL_GAP = 8.dp
private val WORDS_END = 10.dp
private const val INLINE_LABEL_SHARE = 0.4f
private const val ACTION_SHARE = 0.5f

/**
 * Room inside the panel from which the controls join the words' line, as main's `@xl` does. Main's box crosses `@xl`
 * (36rem) in its 40rem column; this app's Start column on a tablet is narrower (the pane beside takes the rest), so the
 * switch is set by the room a tablet's box has, and a phone's box stays under it.
 */
private val WIDE_BOX = 480.dp
