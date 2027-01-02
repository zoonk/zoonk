package com.zoonk.android.ui.components

import android.text.format.DateFormat
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDefaults
import androidx.compose.material3.adaptive.separatingHorizontalHingeBounds
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.view.WindowCompat
import com.zoonk.android.R
import com.zoonk.android.app.HoldsWork
import com.zoonk.android.ui.scaffold.HoldUntilFoldsRead
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.balanced
import java.time.LocalTime
import kotlin.math.roundToInt

/**
 * Material's alert dialog. Across an unfolded book foldable's fold its window keeps to the page
 * after the fold, as [ModalBottomSheet] does, and on a tabletop it sits on the flat half with the
 * controls, instead of centered across either fold.
 */
@Composable
fun AlertDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    dismissButton: @Composable (() -> Unit)? = null,
    title: @Composable (() -> Unit)? = null,
    text: @Composable (() -> Unit)? = null,
) {
    HoldsWork()
    val place = dialogPlace()

    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismissRequest,
        // Material's dialog has no slot of its own for its window, and its confirm button is always there.
        confirmButton = {
            WindowAt(place)
            confirmButton()
        },
        modifier = place.width?.let { Modifier.widthIn(max = it - PAGE_MARGIN * 2) } ?: Modifier,
        dismissButton = dismissButton,
        title = title?.let { { BalancedTitle(it) } },
        text = text,
    )
}

/** A title's lines are balanced, so none ends on a word alone. */
@Composable
private fun BalancedTitle(title: @Composable () -> Unit) {
    ProvideTextStyle(LocalTextStyle.current.balanced(), title)
}

/** Material's date picker dialog, off a foldable's fold as [AlertDialog] is. */
@Composable
fun DatePickerDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    dismissButton: @Composable (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    HoldsWork()
    val place = dialogPlace()

    androidx.compose.material3.DatePickerDialog(
        onDismissRequest = onDismissRequest,
        confirmButton = confirmButton,
        dismissButton = dismissButton,
    ) {
        WindowAt(place)
        content()
    }
}

/**
 * Material's clock for a time of day, in the device's 12- or 24-hour style, off a foldable's fold
 * as [AlertDialog] is.
 */
@Composable
fun TimeOfDayDialog(
    initial: LocalTime,
    title: String = stringResource(R.string.reminders_time_title),
    done: String = stringResource(R.string.reminders_save),
    cancel: String = stringResource(R.string.reminders_cancel),
    onPick: (LocalTime) -> Unit,
    onDismiss: () -> Unit,
) {
    HoldsWork()
    val place = dialogPlace()
    val state = rememberTimePickerState(initial.hour, initial.minute, DateFormat.is24HourFormat(LocalContext.current))

    androidx.compose.material3.TimePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    onPick(LocalTime.of(state.hour, state.minute))
                    onDismiss()
                },
            ) { Text(done) }
        },
        title = { BalancedTitle { Text(title) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(cancel) } },
    ) {
        WindowAt(place)
        val colors = MaterialTheme.colorScheme
        TimePicker(
            state,
            colors =
                TimePickerDefaults.colors(
                    selectorColor = colors.primary,
                    clockDialSelectedContentColor = colors.onPrimary,
                    timeSelectorSelectedContainerColor = colors.primary,
                    timeSelectorSelectedContentColor = colors.onPrimary,
                ),
        )
    }
}

/**
 * A dialog that fills the window behind the system bars. The bars show its own surface with no
 * scrim, since [content] pads itself clear of them, and their icons follow its theme.
 * It covers the window's snackbars: [content] shows them with a [SnackbarHost] where its layout has
 * room, or they wait until it closes.
 */
@Composable
fun FullScreenDialog(
    onDismissRequest: () -> Unit,
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    Dialog(onDismissRequest, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        HoldUntilFoldsRead()
        val view = LocalView.current
        SideEffect {
            val window = (view.parent as? DialogWindowProvider)?.window ?: return@SideEffect
            WindowCompat.getInsetsController(window, view).run {
                isAppearanceLightStatusBars = !darkTheme
                isAppearanceLightNavigationBars = !darkTheme
            }
        }
        SnackbarLayerOver(content)
    }
}

/**
 * Where a dialog's window sits, from the window's middle: on the page after a book's fold, as wide
 * as that page ([width]), on a tabletop's flat half, or in the middle. Taller than that half, the
 * window stays on screen and keeps its height, with its buttons on the flat half.
 */
private data class DialogPlace(
    val width: Dp?,
    val x: Dp,
    val y: Dp,
)

@Composable
private fun dialogPlace(): DialogPlace {
    val density = LocalDensity.current
    val window =
        with(density) {
            LocalWindowInfo.current.containerSize.width
                .toDp()
        }
    pageFold(window)?.let { fold ->
        val towardEnd = if (LocalLayoutDirection.current == LayoutDirection.Ltr) 1 else -1
        return DialogPlace(width = window - fold.end, x = fold.end / 2 * towardEnd, y = 0.dp)
    }
    val tabletop = windowAdaptiveInfo().windowPosture.separatingHorizontalHingeBounds.firstOrNull()
    return DialogPlace(width = null, x = 0.dp, y = tabletop?.let { with(density) { (it.bottom / 2).toDp() } } ?: 0.dp)
}

/**
 * Material centers a dialog's window in the app's; this moves it to [place] through the window
 * itself, which only the dialog's own content can reach. A book folding flat from a tabletop leaves
 * the dialog open, so it moves back to the middle.
 */
@Composable
private fun WindowAt(place: DialogPlace) {
    HoldUntilFoldsRead()
    val window = (LocalView.current.parent as? DialogWindowProvider)?.window ?: return
    val density = LocalDensity.current

    SideEffect {
        val attributes = window.attributes
        val width = place.width?.let { with(density) { it.toPx().roundToInt() } } ?: attributes.width
        val x = with(density) { place.x.toPx().roundToInt() }
        val y = with(density) { place.y.toPx().roundToInt() }
        if (attributes.width != width || attributes.x != x || attributes.y != y) {
            window.attributes =
                attributes.apply {
                    this.width = width
                    this.x = x
                    this.y = y
                }
        }
    }
}

private val PAGE_MARGIN = 24.dp
