package com.zoonk.android.feature.guide

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf

/** A turn about pressing a part of a template's own drawing: what each part is called, and the last press when it didn't fit. */
@Immutable
internal class ToolTaps(
    val names: Map<String, String>,
    val wrong: String?,
)

internal val LocalToolTaps = compositionLocalOf<ToolTaps?> { null }
