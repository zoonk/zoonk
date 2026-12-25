package com.zoonk.android.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
fun LinkButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
) = TextButton(
    onClick = onClick,
    modifier = modifier,
    enabled = enabled,
    busy = busy,
    edge = ButtonEdge.Start,
) {
    LinkLabel(text)
}
