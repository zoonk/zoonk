package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.offset
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SheetState
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import com.zoonk.android.app.SnackbarLayer
import com.zoonk.android.ui.scaffold.HoldUntilFoldsRead
import com.zoonk.android.ui.scaffold.screenSplit
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun rememberExpandedBottomSheetState(): SheetState =
    rememberBottomSheetState(
        initialValue = SheetValue.Hidden,
        enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded),
    )

/**
 * Material's modal bottom sheet, as tall as what it holds: opened at half the window, its last lines sit under the
 * gesture bar. Across an unfolded book foldable's fold, or a spread's split on a
 * wide window ([screenSplit]), it sits on the page after it, as the open iPhone Duo moves its sheets,
 * instead of centered across it: a sheet opened from a lesson then covers the learner's turn and
 * leaves the question in view. Its window covers the window's snackbars, so one raised while it's
 * open waits until it closes ([SnackbarLayer]); it shows its own feedback in place.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ModalBottomSheet(
    onDismissRequest: () -> Unit,
    modifier: Modifier = Modifier,
    sheetState: SheetState = rememberExpandedBottomSheetState(),
    content: @Composable ColumnScope.() -> Unit,
) {
    val window =
        with(LocalDensity.current) {
            LocalWindowInfo.current.containerSize.width
                .toDp()
        }
    val fold = screenSplit(window)
    val scope = rememberCoroutineScope()

    SnackbarLayerOver {
        androidx.compose.material3.ModalBottomSheet(
            onDismissRequest = {
                onDismissRequest()
                // Material has slid it away by now. One that stays open (a save still on its way) comes back, or it would sit
                // unseen over the page and take its presses; one that closed takes this with it.
                scope.launch {
                    repeat(FRAMES_TO_CLOSE) { withFrameNanos {} }
                    sheetState.show()
                }
            },
            // Material centers the sheet in the window; half the fold's end moves it onto the page after it.
            modifier = if (fold == null) modifier else modifier.offset(x = fold.end / 2),
            sheetState = sheetState,
            sheetMaxWidth =
                if (fold ==
                    null
                ) {
                    BottomSheetDefaults.SheetMaxWidth
                } else {
                    minOf(BottomSheetDefaults.SheetMaxWidth, window - fold.end)
                },
        ) {
            HoldUntilFoldsRead()
            content()
        }
    }
}

/** A screen's own answer to a dismissal is drawn by then. */
private const val FRAMES_TO_CLOSE = 2
