package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ButtonElevation
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonColors
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/*
 * Main's buttons, one look per role: the main action filled with ink, a secondary one see-through with
 * an `input` line and ink words, main's `secondary` variant with ink words on a quiet fill, a quiet one
 * with words alone, and a destructive one in pink-red words on its tint. All take main's `rounded-lg` (`rounded-md` when small) instead of Material's pill, and no
 * shadow. Material's own buttons are reported by the `MaterialButton` lint check outside this file.
 * Every size keeps Material's 48dp touch target.
 *
 * Every one is `busy` while its own work runs, and a disabled one may stay `focusableWhenDisabled`, as main's do (Busy.kt).
 *
 * A button shows its words and at most one glyph (a [ButtonIcon]): before them (`leadingIcon`) or after them
 * (`trailingIcon`, main's `iconPosition="end"`, such as [ForwardIcon]), never both. Busy, the spinner takes the
 * glyph's place, or covers the words of a button without one, and the button keeps its size.
 */

/** Main's sizes: [Large] (`lg`, 44dp) for a screen's action, [Small] (`sm`, 30dp) beside text, [Medium] elsewhere. */
enum class ButtonSize { Small, Medium, Large }

/** The size of the buttons inside, unless they pick one: an action bar makes its buttons [ButtonSize.Large]. */
val LocalButtonSize = staticCompositionLocalOf { ButtonSize.Medium }

/** The edge a bare button's ink sits on: the start or the end of its column, row or bar. */
enum class ButtonEdge { Start, End }

/**
 * How far inside a bar's actions its end edge is: a bar lines its actions up by an icon button's glyph, whose blank
 * already covers that much of an end button's pull.
 */
internal val LocalBarEndBlank = staticCompositionLocalOf { 0.dp }

/** A Material Symbol for a button's `leadingIcon` or `trailingIcon`, sized by its slot. */
@Composable
fun ButtonIcon(
    @DrawableRes id: Int,
) = Icon(painterResource(id), contentDescription = null)

/** Main's `FORWARD_ICON`: the one glyph that trails words that go forward (next, continue, see the result), in their color. */
val ForwardIcon: @Composable () -> Unit = { ButtonIcon(R.drawable.ic_chevron_right) }

/** A screen's main action: its words, with main's glyph where it has one. */
@Composable
fun Button(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    size: ButtonSize = LocalButtonSize.current,
    shape: Shape = size.shape(),
    colors: ButtonColors = mainButtonColors(),
    contentPadding: PaddingValues = size.contentPadding(leadingIcon != null, trailingIcon != null),
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    TakeMainKey(modifier, onClick.takeIf { enabled && !busy })
    FilledButton(
        onClick = onClick,
        modifier = modifier,
        variant = LayoutPart.Variant.Filled,
        enabled = enabled,
        busy = busy,
        focusableWhenDisabled = focusableWhenDisabled,
        leadingIcon = leadingIcon,
        trailingIcon = trailingIcon,
        size = size,
        shape = shape,
        colors = colors,
        contentPadding = contentPadding,
        interactionSource = interactionSource,
        content = content,
    )
}

@Composable
private fun FilledButton(
    onClick: () -> Unit,
    modifier: Modifier,
    variant: LayoutPart.Variant,
    enabled: Boolean,
    busy: Boolean,
    focusableWhenDisabled: Boolean,
    leadingIcon: (@Composable () -> Unit)?,
    trailingIcon: (@Composable () -> Unit)?,
    size: ButtonSize,
    shape: Shape,
    colors: ButtonColors,
    contentPadding: PaddingValues,
    interactionSource: MutableInteractionSource?,
    content: @Composable RowScope.() -> Unit,
) {
    val held = held(busy, enabled, focusableWhenDisabled)
    DrawnBox {
        androidx.compose.material3.Button(
            onClick = { if (!held) onClick() },
            modifier =
                modifier
                    .keyboardRing(shape)
                    .action(variant)
                    .sized(size)
                    .busy(held),
            enabled = enabled || held,
            shape = shape,
            colors = colors.disabledWhen(held && !busy),
            elevation = null,
            contentPadding = NO_PADDING,
            interactionSource = interactionSource,
            content = { Labeled(size) { ButtonContent(busy, leadingIcon, trailingIcon, size.iconSize(), contentPadding, content) } },
        )
    }
}

/** Main's `secondary` button: ink words on a quiet fill, as main draws the lesson's "I don't know yet" in place of Check. */
@Composable
fun SecondaryButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    size: ButtonSize = LocalButtonSize.current,
    contentPadding: PaddingValues = size.contentPadding(leadingIcon != null, trailingIcon != null),
    content: @Composable RowScope.() -> Unit,
) {
    val fill = MaterialTheme.zoonk.secondary
    val words = MaterialTheme.colorScheme.onSurface
    FilledButton(
        onClick = onClick,
        modifier = modifier,
        variant = LayoutPart.Variant.Secondary,
        enabled = enabled,
        busy = busy,
        focusableWhenDisabled = focusableWhenDisabled,
        leadingIcon = leadingIcon,
        trailingIcon = trailingIcon,
        size = size,
        colors =
            ButtonDefaults.buttonColors(
                containerColor = fill,
                contentColor = words,
                disabledContainerColor = fill.copy(alpha = fill.alpha * DISABLED_ALPHA),
                disabledContentColor = words.copy(alpha = DISABLED_ALPHA),
            ),
        shape = size.shape(),
        contentPadding = contentPadding,
        interactionSource = null,
        content = content,
    )
}

/**
 * Main's `destructive` button: pink-red words on their tint, for an action that removes something.
 * A dialog's confirmation stays Material's `TextButton` in `error`.
 */
@Composable
fun DestructiveButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    size: ButtonSize = LocalButtonSize.current,
    contentPadding: PaddingValues = size.contentPadding(leadingIcon != null, trailingIcon != null),
    content: @Composable RowScope.() -> Unit,
) {
    val words = MaterialTheme.colorScheme.error
    val tint = MaterialTheme.colorScheme.errorContainer
    FilledButton(
        onClick = onClick,
        modifier = modifier,
        variant = LayoutPart.Variant.Destructive,
        enabled = enabled,
        busy = busy,
        focusableWhenDisabled = focusableWhenDisabled,
        leadingIcon = leadingIcon,
        trailingIcon = trailingIcon,
        size = size,
        colors =
            ButtonDefaults.buttonColors(
                containerColor = tint,
                contentColor = words,
                disabledContainerColor = tint.copy(alpha = tint.alpha * DISABLED_ALPHA),
                disabledContentColor = words.copy(alpha = DISABLED_ALPHA),
            ),
        shape = size.shape(),
        contentPadding = contentPadding,
        interactionSource = null,
        content = content,
    )
}

/**
 * Material draws outlined buttons' borders in `outlineVariant`, our hairline `border`, which nearly
 * vanishes in dark theme, and their labels in a muted grey. Main's outline buttons use `--input`,
 * our `outline`, with ink labels, so these take both. Disabled, main dims the whole button to half
 * (`opacity-50`), where Material would leave its words at 38%, so these dim their words and line to half.
 */
@Composable
fun OutlinedButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    size: ButtonSize = LocalButtonSize.current,
    shape: Shape = size.shape(),
    colors: ButtonColors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface),
    elevation: ButtonElevation? = null,
    border: BorderStroke? = outlinedBorder(enabled || busy, ButtonDefaults.outlinedButtonBorder(enabled || busy)),
    contentPadding: PaddingValues = size.contentPadding(leadingIcon != null, trailingIcon != null),
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val held = held(busy, enabled, focusableWhenDisabled)
    DrawnBox {
        androidx.compose.material3.OutlinedButton(
            onClick = { if (!held) onClick() },
            modifier =
                modifier
                    .keyboardRing(shape)
                    .action(LayoutPart.Variant.Outline)
                    .sized(size)
                    .busy(held),
            enabled = enabled || held,
            shape = shape,
            colors = colors.dimmedWhenDisabled().disabledWhen(held && !busy),
            elevation = elevation,
            border = border,
            contentPadding = NO_PADDING,
            interactionSource = interactionSource,
            content = { Labeled(size) { ButtonContent(busy, leadingIcon, trailingIcon, size.iconSize(), contentPadding, content) } },
        )
    }
}

/**
 * Main's `ghost` button: ink words, no line. A bare button that starts or ends a column, a row or a bar passes
 * that [edge] (main's `edge`), so its words or glyph, which a learner sees, sit on the edge instead of its box.
 */
@Composable
fun TextButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    edge: ButtonEdge? = null,
    size: ButtonSize = LocalButtonSize.current,
    shape: Shape = size.shape(),
    colors: ButtonColors = ButtonDefaults.textButtonColors(),
    elevation: ButtonElevation? = null,
    border: BorderStroke? = null,
    contentPadding: PaddingValues = size.contentPadding(leadingIcon != null, trailingIcon != null),
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val held = held(busy, enabled, focusableWhenDisabled)
    DrawnBox {
        androidx.compose.material3.TextButton(
            onClick = { if (!held) onClick() },
            modifier =
                modifier
                    .onEdge(edge, contentPadding)
                    .keyboardRing(shape)
                    .action(LayoutPart.Variant.Ghost)
                    .sized(size)
                    .busy(held),
            enabled = enabled || held,
            shape = shape,
            colors = colors.disabledWhen(held && !busy),
            elevation = elevation,
            border = border,
            contentPadding = NO_PADDING,
            interactionSource = interactionSource,
            content = { Labeled(size) { ButtonContent(busy, leadingIcon, trailingIcon, size.iconSize(), contentPadding, content) } },
        )
    }
}

/**
 * Main's `size="icon"` outline button: `rounded-lg`, never a circle, as tall as a [ButtonSize.Large] action beside it.
 * Its layout box is the button it draws, so it ends on its row's edge and sits level with the line beside it; a tap
 * anywhere in the 48dp target around it still presses it.
 */
@Composable
fun OutlinedIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    size: ButtonSize = LocalButtonSize.current,
    shape: Shape = ICON_BUTTON_SHAPE,
    colors: IconButtonColors = IconButtonDefaults.outlinedIconButtonColors(contentColor = MaterialTheme.colorScheme.onSurface),
    border: BorderStroke? = outlinedBorder(enabled || busy, IconButtonDefaults.outlinedIconButtonBorder(enabled || busy)),
    interactionSource: MutableInteractionSource? = null,
    content: @Composable () -> Unit,
) = CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
    androidx.compose.material3.OutlinedIconButton(
        onClick = { if (!busy) onClick() },
        modifier =
            (
                if (size ==
                    ButtonSize.Large
                ) {
                    // In a task's bar it's as tall as the labeled buttons beside it, which larger text grows.
                    modifier.then(if (LocalInTaskActions.current) Modifier.fillMaxHeight() else Modifier).size(largeButtonHeight())
                } else {
                    modifier
                }
            ).keyboardRing(shape).taskIcon().action(LayoutPart.Variant.Outline).busy(busy),
        enabled = enabled || busy,
        shape = shape,
        colors = colors.dimmedWhenDisabled(),
        border = border,
        interactionSource = interactionSource,
        content = { BusyContent(busy, content) },
    )
}

/** Every icon button's corners (main's `rounded-lg`), whichever Material button draws it: never Material's circle. */
val ICON_BUTTON_SHAPE: Shape = RoundedCornerShape(ZoonkRadius.lg)

/** Material's filled icon button, which can be [busy] as the others are: a composer's send. */
@Composable
fun FilledIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    shape: Shape = ICON_BUTTON_SHAPE,
    colors: IconButtonColors = IconButtonDefaults.filledIconButtonColors(),
    content: @Composable () -> Unit,
) = androidx.compose.material3.FilledIconButton(
    onClick = { if (!busy) onClick() },
    modifier =
        modifier
            .keyboardRing(shape)
            .taskIcon()
            .action(LayoutPart.Variant.Filled)
            .busy(busy),
    enabled = enabled || busy,
    shape = shape,
    colors = colors,
    content = { BusyContent(busy, content) },
)

/**
 * A filled icon button that sends (a question, a message), disabled as main's main action is: `muted` with its glyph
 * in `muted-foreground`. A copy of Material's colors, whose builder takes the glyph's color from around the button.
 */
@Composable
fun sendButtonColors(): IconButtonColors =
    IconButtonDefaults.filledIconButtonColors().copy(
        disabledContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        disabledContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
    )

/** Main's disabled main action: `secondary` with its words in `muted-foreground`, not Material's translucent ink. */
@Composable
private fun mainButtonColors(): ButtonColors =
    ButtonDefaults.buttonColors(
        disabledContainerColor = MaterialTheme.zoonk.secondary,
        disabledContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
    )

private fun ButtonSize.shape(): Shape = RoundedCornerShape(if (this == ButtonSize.Small) ZoonkRadius.md else ZoonkRadius.lg)

/** A glyph brings its side in a little, as main's `has-data-[icon=inline-start]` and `inline-end` do. */
private fun ButtonSize.contentPadding(
    leadingIcon: Boolean,
    trailingIcon: Boolean,
): PaddingValues {
    val vertical = if (this == ButtonSize.Small) 4.dp else 8.dp
    return PaddingValues(
        start = sidePadding(leadingIcon),
        top = vertical,
        end = sidePadding(trailingIcon),
        bottom = vertical,
    )
}

private fun ButtonSize.sidePadding(icon: Boolean): Dp =
    when {
        this == ButtonSize.Small -> if (icon) 8.dp else 10.dp
        else -> if (icon) 12.dp else 16.dp
    }

/**
 * Material's icon button centers its 24dp glyph in a 48dp box. At the end or start of a row or a bar, the box gives
 * up that blank room on [edge]'s side, so the glyph, which a learner sees, sits on the edge.
 */
fun Modifier.iconButtonEdge(edge: ButtonEdge): Modifier =
    layout { measurable, constraints ->
        val pull = ICON_BUTTON_BLANK.roundToPx()
        val placeable = measurable.measure(constraints)
        layout(placeable.width - pull, placeable.height) { placeable.placeRelative(if (edge == ButtonEdge.Start) -pull else 0, 0) }
    }

internal val ICON_BUTTON_BLANK = (48.dp - 24.dp) / 2

/** The box gives up the padding on [edge]'s side and the button draws past it there, so the ink starts or ends the box. */
@Composable
private fun Modifier.onEdge(
    edge: ButtonEdge?,
    padding: PaddingValues,
): Modifier {
    val barBlank = LocalBarEndBlank.current
    return if (edge == null) {
        this
    } else {
        layout { measurable, constraints ->
            val pull =
                when (edge) {
                    ButtonEdge.Start -> padding.calculateStartPadding(layoutDirection)
                    ButtonEdge.End -> (padding.calculateEndPadding(layoutDirection) - barBlank).coerceAtLeast(0.dp)
                }.roundToPx()
            val placeable = measurable.measure(constraints)
            layout(placeable.width - pull, placeable.height) { placeable.placeRelative(if (edge == ButtonEdge.Start) -pull else 0, 0) }
        }
    }
}

private fun ButtonSize.iconSize(): Dp = if (this == ButtonSize.Small) 16.dp else ButtonDefaults.IconSize

// A minimum height overrides Material's 40dp; it grows with the words at larger font sizes.
@Composable
private fun Modifier.sized(size: ButtonSize): Modifier =
    when (size) {
        ButtonSize.Small -> heightIn(min = 30.dp)
        ButtonSize.Medium -> this
        ButtonSize.Large -> heightIn(min = largeButtonHeight())
    }

/**
 * A button's layout box is the button it draws, so the words above it sit at the gap their column sets and a bar's
 * buttons sit as far from its edges as main's: Compose still takes a tap anywhere in the 48dp touch target around it,
 * and reports that target, as the web's and Apple's buttons take taps past their ink.
 */
@Composable
internal fun DrawnBox(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified, content)
}

/** Material writes every button's words in `labelLarge`; a small one takes main's 13sp. */
@Composable
private fun Labeled(
    size: ButtonSize,
    content: @Composable () -> Unit,
) {
    if (size == ButtonSize.Small) ProvideTextStyle(MaterialTheme.typography.labelMedium, content) else content()
}

/** Material's width. Disabled, the outline dims to half, as main dims a disabled button. */
@Composable
private fun outlinedBorder(
    enabled: Boolean,
    material: BorderStroke,
): BorderStroke {
    val outline = MaterialTheme.colorScheme.outline
    return BorderStroke(material.width, if (enabled) outline else outline.dimmed())
}

private const val DISABLED_ALPHA = 0.5f

private fun Color.dimmed(): Color = copy(alpha = alpha * DISABLED_ALPHA)

/** Main's disabled outline button: its fill and words at half, as `opacity-50` draws them. */
private fun ButtonColors.dimmedWhenDisabled(): ButtonColors =
    copy(disabledContainerColor = containerColor.dimmed(), disabledContentColor = contentColor.dimmed())

private fun IconButtonColors.dimmedWhenDisabled(): IconButtonColors =
    copy(disabledContainerColor = containerColor.dimmed(), disabledContentColor = contentColor.dimmed())

private val NO_PADDING = PaddingValues()

private fun Modifier.action(variant: LayoutPart.Variant): Modifier = layoutPart(LayoutPart.ACTIONS, LayoutPart.Part.Action, variant)

/** A screen action's height, for text that stands in a button's place. */
@Composable
fun largeButtonHeight(): Dp =
    with(LocalDensity.current) {
        maxOf(
            44.dp,
            MaterialTheme.typography.labelLarge.lineHeight
                .toDp() + 16.dp,
        )
    }

@Composable
internal fun Modifier.keyboardRing(
    shape: Shape,
    insetBy: Dp = 0.dp,
): Modifier {
    val input = LocalInputModeManager.current
    val focused = remember { mutableStateOf(false) }
    return onFocusChanged { focused.value = it.isFocused }
        .focusRing(shape, MaterialTheme.colorScheme.primary, insetBy) { focused.value && input.inputMode == InputMode.Keyboard }
}

/** The bar's end icons hang over the edge by their empty touch room. Keep the ring around the visible state layer. */
@Composable
internal fun Modifier.navigationRing(): Modifier = keyboardRing(CircleShape, insetBy = 5.dp)
