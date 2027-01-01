package com.zoonk.android.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color

/*
 * Main's `Surface`, as iOS's `panel()`: one self-contained thing on the page, on `card` with a `border`
 * hairline, main's `rounded-xl` and no shadow. Material's own cards fill with the page's `surface`, so they're
 * reported by the `MaterialCard` lint check outside this file.
 */

/** The fill of a card, for marks drawn inside one that cut gaps in it. */
val cardColor: Color
    @Composable @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.surfaceContainerLow

@Composable
fun OutlinedCard(
    modifier: Modifier = Modifier,
    containerColor: Color = cardColor,
    border: BorderStroke = CardDefaults.outlinedCardBorder(),
    content: @Composable ColumnScope.() -> Unit,
) {
    androidx.compose.material3.OutlinedCard(
        modifier = modifier,
        colors = CardDefaults.outlinedCardColors(containerColor = containerColor),
        border = border,
        content = content,
    )
}

@Composable
fun OutlinedCard(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    containerColor: Color = cardColor,
    content: @Composable ColumnScope.() -> Unit,
) {
    androidx.compose.material3.OutlinedCard(
        onClick = onClick,
        modifier = modifier,
        colors = CardDefaults.outlinedCardColors(containerColor = containerColor),
        content = content,
    )
}
