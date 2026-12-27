package com.zoonk.android.feature.catalog

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableStateSetOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.LayoutBoundsHolder
import androidx.compose.ui.layout.onVisibilityChanged
import androidx.compose.ui.res.stringResource
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.TaskActions

/** A page's own starts ([pageStart]) and which of them are on screen, inside [viewport], where the page scrolls. */
@Stable
internal class PageStarts(
    met: Boolean = false,
) {
    val viewport = LayoutBoundsHolder()
    private val onScreen = mutableStateSetOf<Any>()

    // Until the page's own start first shows, there's nothing to stand in for.
    private var met by mutableStateOf(met)

    val areAway: Boolean get() = met && onScreen.isEmpty()

    fun show(
        start: Any,
        isShown: Boolean,
    ) {
        if (isShown) {
            onScreen += start
            met = true
        } else {
            onScreen -= start
        }
    }

    companion object {
        val Saver: Saver<PageStarts, Boolean> = Saver(save = { it.met }, restore = { PageStarts(it) })
    }
}

internal val LocalPageStarts = staticCompositionLocalOf<PageStarts?> { null }

@Composable
internal fun rememberPageStarts(): PageStarts = rememberSaveable(saver = PageStarts.Saver) { PageStarts() }

/** One of the page's own starts, which [pinnedStart] stays away from. */
@Composable
internal fun Modifier.pageStart(): Modifier {
    val starts = LocalPageStarts.current ?: return this
    val key = remember { Any() }
    DisposableEffect(starts) { onDispose { starts.show(key, isShown = false) } }
    return onVisibilityChanged(minFractionVisible = ANY_OF_IT, viewportBounds = starts.viewport) { starts.show(key, it) }
}

/**
 * Main's `StickyStartBar`: a visitor's copy of the page's start in the bottom bar, once the page's own have scrolled away, so one
 * is always in reach and never two.
 */
@Composable
internal fun pinnedStart(
    app: AppContainer,
    navigator: AppNavigator,
    starts: PageStarts,
    route: AppRoute,
    @StringRes label: Int,
    icon: (@Composable () -> Unit)? = null,
): (@Composable ColumnScope.() -> Unit)? {
    if (!isVisitor(app) || !starts.areAway) return null

    return {
        TaskActions { main ->
            Button(onClick = { navigator.open(route) }, modifier = main, trailingIcon = icon) { Text(stringResource(label)) }
        }
    }
}

private const val ANY_OF_IT = 0.01f
