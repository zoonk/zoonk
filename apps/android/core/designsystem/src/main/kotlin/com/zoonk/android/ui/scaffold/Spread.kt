package com.zoonk.android.ui.scaffold

import androidx.compose.material3.adaptive.allVerticalHingeBounds
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass

/**
 * Decides once for the whole screen where its two pages meet, so its frame, bars, snackbars, sheets and pages ([spreadFold]) agree
 * on every frame. A tall window splits only with something that [fillsPage] beside the turn, as a title alone would face its
 * answers across an empty half. With [spreads] false a fold still splits it. The first page takes [leadingShare] of a window with
 * no fold, for a few words beside something wider, such as code.
 */
@Composable
fun SpreadScreen(
    result: Boolean = false,
    spreads: Boolean = true,
    hasPassage: Boolean = false,
    fillsPage: Boolean = false,
    leadingShare: Float = HALF_WINDOW,
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(
        LocalSpread provides
            spread(
                acrossWindow = spreads && (fillsPage || isShortWindow()),
                result = result,
                hasPassage = hasPassage,
                leadingShare = leadingShare,
            ),
        content = content,
    )
}

/**
 * A result outside a [SpreadScreen] (a run's, a summary): as a spread does, it decides
 * once for the screen where its pages ([ResultPages]) and bars meet, which is only across an unfolded
 * book's fold, at any text size there. Elsewhere it's one column.
 */
@Composable
fun ResultScreen(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalSpread provides spread(acrossWindow = false, result = true), content = content)
}

/** Whether the [SpreadScreen] around this shows its two pages, for what's decided beside them, such as an action bar. */
@Composable
fun spreadShows(): Boolean = LocalSpread.current?.shows == true

/** Whether an unfolded book's fold crosses this window, which makes each of its pages about a phone wide. */
@Composable
fun isUnfoldedBook(): Boolean = windowAdaptiveInfo().windowPosture.allVerticalHingeBounds.isNotEmpty()

/**
 * Whether this sits on a book's page: anywhere in a window an unfolded book's fold crosses, or on a
 * [SpreadScreen]'s page while it shows two. A book's page is about a phone wide, so what follows
 * main's breakpoints there lays out as on a phone.
 */
@Composable
fun isOnBookPage(): Boolean = isUnfoldedBook() || spreadShows()

/**
 * Where a page [width] wide splits, for what keeps off the split (a bar, a snackbar, a sheet): inside
 * a [SpreadScreen] where it splits, elsewhere at an unfolded book's fold ([pageFold]).
 */
@Composable
fun screenSplit(
    width: Dp,
    span: PageSpan? = null,
): PageFold? {
    val spread = LocalSpread.current ?: return pageFold(width, span)
    return spread.split?.let { foldAt(listOf(it), width, span) }
}

/** Where the screen's pages meet ([split], or none), and whether they show. */
@Immutable
internal data class Spread(
    val split: Rect?,
    val shows: Boolean,
    val passage: Boolean = false,
)

@Composable
fun passageBeside(): Boolean = LocalSpread.current?.passage == true

/** A window with no height to spare, such as a phone in landscape. */
@Composable
private fun isShortWindow(): Boolean =
    with(LocalDensity.current) {
        LocalWindowInfo.current.containerSize.height
            .toDp() < 480.dp
    }

@Composable
fun passageFitsBeside(): Boolean {
    val window = LocalWindowInfo.current.containerSize
    return with(LocalDensity.current) {
        isShortWindow() && window.width.toDp() >= maxOf(560.dp, MINIMUM_PANE * 2 * fontScale)
    } && !isUnfoldedBook()
}

/** Whether a question outside a [SpreadScreen], such as the setup's tests, splits without a fold, where a [SpreadScreen] would. */
@Composable
fun readingBeside(
    hasPassage: Boolean,
    fillsPage: Boolean,
): Boolean {
    val spread = spread(acrossWindow = fillsPage || isShortWindow(), result = false, hasPassage = hasPassage)
    return !isUnfoldedBook() && spread.shows
}

private const val HALF_WINDOW = 0.5f

internal val LocalSpread = compositionLocalOf<Spread?> { null }

@Composable
private fun spread(
    acrossWindow: Boolean,
    result: Boolean,
    hasPassage: Boolean = false,
    leadingShare: Float = HALF_WINDOW,
): Spread {
    val info = windowAdaptiveInfo()
    val density = LocalDensity.current
    val window = LocalWindowInfo.current.containerSize
    val hinge = info.windowPosture.allVerticalHingeBounds.firstOrNull()
    val passage = hasPassage && acrossWindow && passageFitsBeside()
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val turn = window.width * if (rtl) 1 - leadingShare else leadingShare
    val middle =
        Rect(turn, 0f, turn, window.height.toFloat())
            .takeIf {
                passage ||
                    (
                        acrossWindow &&
                            window.width > window.height &&
                            info.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)
                    )
            }
    val pages = hinge ?: middle
    val textScale = if (result && hinge != null) 1f else density.fontScale.coerceAtLeast(1f)
    val shows = pages != null && with(density) { minOf(pages.left, window.width - pages.right).toDp() } >= MINIMUM_PANE * textScale

    // A fold stays where bars keep off even when the text is too large for two pages; a window's middle is only a split
    // while the pages show.
    return Spread(split = hinge ?: middle?.takeIf { shows }, shows = shows, passage = passage && shows)
}
