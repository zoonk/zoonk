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
    focusableWhenDisabled: Boolean = false,
    size: ButtonSize = LocalButtonSize.current,
) = TextButton(
    onClick = onClick,
    modifier = modifier,
    enabled = enabled,
    busy = busy,
    focusableWhenDisabled = focusableWhenDisabled,
    edge = ButtonEdge.Start,
    size = size,
) {
    LinkLabel(text)
}
