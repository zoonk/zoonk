package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius

private class PianoKey(
    val midi: Int,
    val isBlack: Boolean,
    val whiteIndex: Int,
)

private fun PianoKey.center(whiteWidth: Dp): Dp = if (isBlack) whiteWidth * whiteIndex else whiteWidth * (whiteIndex + HALF)

private fun layoutKeys(): List<PianoKey> =
    (KeyboardFretboard.KEYBOARD_FROM..KeyboardFretboard.KEYBOARD_TO).map { midi ->
        val whiteIndex = (KeyboardFretboard.KEYBOARD_FROM until midi).count { !MusicNotes.isBlackKey(it) }
        PianoKey(midi, MusicNotes.isBlackKey(midi), whiteIndex)
    }

/**
 * Main's `PianoKeyboard`, low notes on the left in every language. With [onPress] each key toggles and the keyboard is one
 * Tab stop whose arrows move between keys; keys stay wide enough to press, narrowing only so the keys it opens marked
 * all fit, and a narrow window scrolls them sideways, opening on the marked keys. Without it the keyboard is a picture
 * that [label] describes.
 */
@Composable
fun PianoKeyboard(
    label: String,
    marks: Map<Int, NoteMarkKind>,
    nameOf: (Int) -> String,
    spokenNameOf: (Int) -> String,
    isPressed: ((Int) -> Boolean)?,
    onPress: ((Int) -> Unit)?,
    enabled: Boolean = true,
) {
    val keys = layoutKeys()
    val whiteCount = keys.count { !it.isBlack }
    val openingMarks = remember { marks.keys }
    val density = LocalDensity.current
    val height = with(density) { KEYBOARD_HEIGHT.toDp() }
    // At the usual text size seven keys fit a 360dp phone and a black key's mark shrinks a little to fit it, as on main.
    // Android grows the mark less than its name, so with larger text a black key keeps room for the whole mark.
    val narrowest =
        if (density.fontScale > 1f) {
            max(MIN_TARGET, (with(density) { NOTE_MARK_SIZE.toDp() } + MARK_INSET) / BLACK_KEY_SHARE)
        } else {
            MIN_TARGET
        }
    val roving = rememberRovingFocus(keys.size)
    val colors = pianoColors(MaterialTheme.colorScheme)

    ProvideLayoutDirection(LayoutDirection.Ltr) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val fitted = maxWidth / whiteCount
            val whiteWidth = if (narrowest * whiteCount <= maxWidth) fitted else max(fitted, narrowest)
            val width = whiteWidth * whiteCount
            val marked = keys.filter { it.midi in openingMarks }.map { it.center(whiteWidth) }
            val opening =
                if (marked.isEmpty() || marked.max() + whiteWidth <= maxWidth) 0.dp else (marked.min() + marked.max()) / 2 - maxWidth / 2
            val openingPx = with(LocalDensity.current) { opening.roundToPx().coerceAtLeast(0) }
            // A resize changes every key's width, so an earlier offset no longer shows the same keys.
            val scroll = remember(maxWidth) { ScrollState(openingPx) }
            if (onPress == null && width > maxWidth) {
                LaunchedEffect(scroll, marks) {
                    val missed = keys.filter { marks[it.midi] == NoteMarkKind.Missed }
                    if (missed.isEmpty()) return@LaunchedEffect
                    val checked = keys.filter { it.midi in marks }
                    val reveal =
                        listOf(checked, missed, missed.take(1)).first { group ->
                            group.last().center(whiteWidth) - group.first().center(whiteWidth) + whiteWidth <= maxWidth ||
                                group.size == 1
                        }
                    val start = reveal.first().center(whiteWidth) - whiteWidth / 2
                    val end = reveal.last().center(whiteWidth) + whiteWidth / 2
                    val left = with(density) { scroll.value.toDp() }
                    if (start < left || end > left + maxWidth) {
                        val target = (start + end - maxWidth) / 2
                        scroll.animateScrollTo(with(density) { target.roundToPx().coerceIn(0, scroll.maxValue) })
                    }
                }
            }
            val board = Modifier.fadingHorizontalScroll(scroll)
            val described =
                if (onPress == null) {
                    board.clearAndSetSemantics { contentDescription = label }
                } else {
                    board.semantics {
                        contentDescription = label
                        isTraversalGroup = true
                    }
                }

            Box(described) {
                Box(Modifier.width(width).height(height)) {
                    // White keys first, so the black keys sit on top of them.
                    keys.sortedBy { it.isBlack }.forEach { key ->
                        val index = keys.indexOf(key)
                        val drawnWidth = if (key.isBlack) whiteWidth * BLACK_KEY_SHARE else whiteWidth
                        val touchWidth = if (key.isBlack) max(drawnWidth, min(44.dp, whiteWidth)) else drawnWidth
                        val left = if (key.isBlack) whiteWidth * key.whiteIndex - touchWidth / 2 else whiteWidth * key.whiteIndex
                        val focus =
                            onPress?.let {
                                Modifier.rovingFocus(roving, index).semantics {
                                    contentDescription = spokenNameOf(key.midi)
                                    traversalIndex = index.toFloat()
                                }
                            } ?: Modifier

                        Key(
                            key = key,
                            mark = marks[key.midi],
                            name = nameOf(key.midi),
                            colors = colors,
                            isPressed = isPressed?.invoke(key.midi),
                            enabled = enabled,
                            onPress = onPress?.let { { it(key.midi) } },
                            drawnWidth = drawnWidth,
                            modifier = Modifier.offset(x = left).width(touchWidth).then(focus),
                        )
                    }
                }
            }
        }
    }
}

/** A black key drawn narrower than a 42dp target still takes taps across 42dp, centered on it, over the white keys beside it. */
@Composable
private fun Key(
    key: PianoKey,
    mark: NoteMarkKind?,
    name: String,
    colors: PianoColors,
    isPressed: Boolean?,
    enabled: Boolean,
    onPress: (() -> Unit)?,
    drawnWidth: Dp,
    modifier: Modifier,
) {
    val interactions = remember { MutableInteractionSource() }
    val focused by interactions.collectIsFocusedAsState()
    val input = LocalInputModeManager.current
    val press =
        onPress?.let {
            if (isPressed == null) {
                Modifier.clickable(interactions, indication = null, enabled = enabled, role = Role.Button, onClick = it)
            } else {
                Modifier.toggleable(isPressed, interactions, indication = null, enabled = enabled, role = Role.Checkbox) { it() }
            }
        } ?: Modifier
    val shape =
        if (key.isBlack) {
            RoundedCornerShape(bottomStart = ZoonkRadius.md, bottomEnd = ZoonkRadius.md)
        } else {
            RoundedCornerShape(bottomStart = ZoonkRadius.xl, bottomEnd = ZoonkRadius.xl)
        }
    val surface =
        Modifier
            .width(drawnWidth)
            .fillMaxHeight()
            .clip(shape)
            .indication(interactions, ripple())
            .then(
                if (key.isBlack) {
                    Modifier.background(colors.black).then(colors.blackBorder?.let { Modifier.border(1.dp, it, shape) } ?: Modifier)
                } else {
                    Modifier.background(colors.white).border(1.dp, colors.whiteBorder, shape)
                },
            )
            // Keys touch, so the ring is inside; keys keep their shade in dark theme, so its ink is the other key's.
            .focusRing(shape, if (key.isBlack) colors.white else colors.black, insetBy = 3.dp) {
                focused && input.inputMode == InputMode.Keyboard
            }

    Box(modifier.fillMaxHeight(if (key.isBlack) BLACK_KEY_HEIGHT else 1f).then(press), contentAlignment = Alignment.TopCenter) {
        Box(surface)
        // Outside the key's clip, so the mark's ring shows whole; the mark itself shrinks to fit its key, as main's does.
        Box(Modifier.align(Alignment.BottomCenter).padding(bottom = if (key.isBlack) 6.dp else 8.dp).clearAndSetSemantics {}) {
            when {
                mark != null -> {
                    val ring = colors.markRing
                    NoteMark(
                        mark,
                        name,
                        Modifier
                            .wrapContentWidth(unbounded = true)
                            .drawBehind { drawCircle(ring, size.minDimension / 2 + MARK_RING.toPx()) },
                        maxSize = drawnWidth - MARK_INSET,
                    )
                }

                // In a mark's box, so the name stays where it is when a mark lands on its key.
                !key.isBlack -> {
                    Box(
                        Modifier.size(
                            min(
                                with(LocalDensity.current) {
                                    NOTE_MARK_SIZE.toDp()
                                },
                                drawnWidth - MARK_INSET,
                            ),
                        ),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            name,
                            color = colors.label,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                            maxLines = 1,
                            softWrap = false,
                            autoSize =
                                TextAutoSize.StepBased(minFontSize = 8.sp, maxFontSize = MaterialTheme.typography.labelMedium.fontSize),
                        )
                    }
                }
            }
        }
    }
}

/**
 * A piano keeps its look in dark theme, as main's does: the white keys turn a soft light gray so they don't glare and the
 * black keys stay black, from the theme's fixed roles, which are the same in light and dark.
 */
internal class PianoColors(
    val white: Color,
    val whiteBorder: Color,
    val black: Color,
    val blackBorder: Color?,
    val label: Color,
    /** Keys keep their shade in dark theme, so a ring in the screen's color sets a mark off a key of its shade. */
    val markRing: Color,
)

internal fun pianoColors(colors: ColorScheme): PianoColors {
    val isDark = colors.surface.luminance() < HALF

    return PianoColors(
        white = if (isDark) colors.primaryFixedDim else colors.surfaceContainerLowest,
        whiteBorder = colors.outline,
        black = colors.onPrimaryFixed,
        blackBorder = colors.outline.takeIf { isDark },
        label = colors.onPrimaryFixedVariant,
        markRing = colors.surface,
    )
}

private const val HALF = 0.5f
private const val BLACK_KEY_SHARE = 0.62f
private const val BLACK_KEY_HEIGHT = 0.45f
private val KEYBOARD_HEIGHT = 144.sp
private val MARK_RING = 2.dp
private val MARK_INSET = 4.dp

// Main's tap width.
private val MIN_TARGET: Dp = 42.dp
