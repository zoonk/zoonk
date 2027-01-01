package com.zoonk.android.ui.code

import android.content.ClipData
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

/** Lines left out of a file. */
private val GAPS = setOf("⋯", "…", "...")

/** The copy button's touch target, whose glyph is centered on the block's first line. */
private val COPY_BUTTON = 48.dp

/** What a first line under the copy button leaves free: the button past the line's own room. */
private val COPY_ROOM = 36.dp

private val COPIED_FOR = 2.seconds

/**
 * A fenced block (main's `CodeBlock`): a file under its name ([title]), with the lines that matter [marked]; what someone types
 * in a terminal, with the [output] it prints; what a program prints; or words to paste, such as a prompt.
 */
@Composable
fun CodeBlock(
    code: String,
    language: String?,
    modifier: Modifier = Modifier,
    marked: List<IntRange> = emptyList(),
    title: String? = null,
    output: String? = null,
    canCopy: Boolean = false,
) {
    val panel =
        modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))
    val line =
        with(LocalDensity.current) {
            MaterialTheme.zoonkType.code.lineHeight
                .toDp()
        }
    if (isProgramOutput(language, title)) {
        ProgramOutput(code, panel.padding(horizontal = PANEL_PADDING, vertical = 10.dp))
        return
    }
    if (language == null && title == null) {
        WordsToPaste(code, line, canCopy, panel)
        return
    }

    val languages = currentCodeLanguages()
    val commands = remember(code, language, title, languages) { readCommands(code, language, title, languages) }
    val hasGap = commands == null && code.lines().any { it.trim() in GAPS }
    // Half a file would run as if it were all of it.
    val isCopyable = canCopy && !hasGap
    val label = stringResource(R.string.richtext_code)
    val top =
        when {
            title != null -> 0.dp
            isCopyable -> PANEL_PADDING
            commands != null -> 8.dp
            else -> PANEL_PADDING_Y
        }
    val firstLineEnd = if (isCopyable && title == null) COPY_ROOM else 0.dp

    ProvideLayoutDirection(LayoutDirection.Ltr) {
        Box(panel) {
            Column {
                title?.let { FileName(it, Modifier.padding(end = if (isCopyable) COPY_BUTTON else PANEL_PADDING)) }
                if (commands == null) {
                    CodeListing(
                        code,
                        language,
                        label,
                        variant = CodeFrameVariant.Panel,
                        marked = marked,
                        // A part of a file has other numbers there.
                        isNumbered = !hasGap && !(title != null && code.firstOrNull()?.isWhitespace() == true),
                        top = top,
                        firstLineEnd = firstLineEnd,
                        // What can be copied is there to be used, so what it's about comes first.
                        canCopy = canCopy,
                    )
                } else {
                    Terminal(
                        commands,
                        output,
                        label,
                        Modifier.padding(start = PANEL_PADDING, end = PANEL_PADDING, top = top, bottom = top.coerceAtLeast(8.dp)),
                        firstLineEnd,
                    )
                }
            }
            if (isCopyable) {
                CopyCode(code, Modifier.align(Alignment.TopEnd).offset(y = if (title == null) buttonTop(top, line) else 0.dp))
            }
        }
    }
}

/** Where the copy button starts, so its glyph is level with a first line [line] tall under [top]. */
private fun buttonTop(
    top: Dp,
    line: Dp,
): Dp = (top + line / 2 - COPY_BUTTON / 2).coerceAtLeast(0.dp)

@Composable
private fun WordsToPaste(
    words: String,
    line: Dp,
    canCopy: Boolean,
    modifier: Modifier,
) = ProvideLayoutDirection(LayoutDirection.Ltr) {
    Box(modifier) {
        val end = if (canCopy) COPY_BUTTON else PANEL_PADDING
        ProgramOutput(words, Modifier.padding(start = PANEL_PADDING, end = end, top = PANEL_PADDING, bottom = PANEL_PADDING))
        if (canCopy) CopyCode(words, Modifier.align(Alignment.TopEnd).offset(y = buttonTop(PANEL_PADDING, line)))
    }
}

@Composable
private fun FileName(
    name: String,
    modifier: Modifier,
) = Text(
    name,
    modifier.heightIn(min = COPY_BUTTON).wrapContentHeight().padding(start = PANEL_PADDING),
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.zoonkType.code,
)

private const val PROMPT = "$ "

/** On a line that goes on with the one above, or says what it's for. */
private const val NO_PROMPT = "  "

/** What someone types, after the `$` a terminal puts there, over what it prints. */
@Composable
private fun Terminal(
    commands: List<CommandLine>,
    output: String?,
    label: String,
    modifier: Modifier,
    firstLineEnd: Dp,
) {
    val written = remember(commands) { commands.joinToString("\n") { it.text } }
    val lines = rememberHighlightedCode(written, "bash")
    val column = codeColumnWidth(MaterialTheme.zoonkType.code)

    Column(modifier.fillMaxWidth().semantics(mergeDescendants = true) { text = AnnotatedString(label) }) {
        commands.forEachIndexed { index, command ->
            CodeLineText(
                lines.getOrElse(index) { emptyList() },
                wraps = true,
                Modifier
                    .fillMaxWidth()
                    .padding(end = if (index == 0) firstLineEnd else 0.dp)
                    .clearAndSetSemantics { text = AnnotatedString(command.text) },
                snippet = true,
                column = column,
                prompt = if (command.isStart) PROMPT else NO_PROMPT,
            )
        }
        output?.let { ProgramOutput(it, Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
fun CopyCode(
    code: String,
    modifier: Modifier = Modifier,
    @StringRes label: Int = R.string.richtext_code_copy,
) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val clipName = stringResource(R.string.richtext_code)
    var copies by remember(code) { mutableIntStateOf(0) }
    val isCopied = copies > 0

    LaunchedEffect(copies) {
        if (copies > 0) {
            delay(COPIED_FOR)
            copies = 0
        }
    }

    IconButton(
        onClick = {
            scope.launch {
                clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(clipName, code)))
                copies++
            }
        },
        modifier = modifier.semantics { liveRegion = LiveRegionMode.Polite },
        colors = IconButtonDefaults.iconButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
    ) {
        Icon(
            painterResource(if (isCopied) R.drawable.ic_check else R.drawable.ic_content_copy),
            contentDescription = stringResource(if (isCopied) R.string.richtext_code_copied else label),
            modifier = Modifier.size(20.dp * glyphScale()),
        )
    }
}
