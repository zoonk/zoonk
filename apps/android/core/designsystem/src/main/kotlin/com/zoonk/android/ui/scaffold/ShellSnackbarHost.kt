package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import com.zoonk.android.app.SnackbarAnchors
import com.zoonk.android.ui.components.SnackbarHost

/** The window's snackbars over its pages, above whatever action bar one has. A task's scaffold shows them over its own. */
@Composable
fun ShellSnackbarHost(
    hostState: SnackbarHostState,
    anchors: SnackbarAnchors,
    contentBottom: () -> Float,
    modifier: Modifier = Modifier,
) {
    val anchorTop = anchors.highest
    val lift =
        if (anchorTop == null) {
            Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
        } else {
            Modifier.padding(bottom = with(LocalDensity.current) { (contentBottom() - anchorTop).coerceAtLeast(0f).toDp() })
        }

    SnackbarHost(
        hostState = hostState,
        modifier = modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)).then(lift),
    )
}
