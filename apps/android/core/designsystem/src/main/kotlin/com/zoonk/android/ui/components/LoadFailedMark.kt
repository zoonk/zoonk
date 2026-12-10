package com.zoonk.android.ui.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.semantics

/** On what a failed load draws, so a render can tell a screen that didn't load from the one it set out to draw. */
val LoadFailed = SemanticsPropertyKey<Unit>("LoadFailed")

internal fun Modifier.loadFailed(): Modifier = semantics { this[LoadFailed] = Unit }
