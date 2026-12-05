package com.zoonk.android.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalDensity

/**
 * Whether the learner's text is large enough that a layout reflows for it, as Apple's accessibility sizes do: a value
 * goes under its title, a button under what it acts on, a screen's suggestions into its scroll.
 */
@Composable
fun isLargeText(): Boolean = LocalDensity.current.fontScale >= LARGE_TEXT

private const val LARGE_TEXT = 1.5f
