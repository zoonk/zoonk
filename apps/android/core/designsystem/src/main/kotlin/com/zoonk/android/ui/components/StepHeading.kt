package com.zoonk.android.ui.components

import androidx.compose.foundation.focusable
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
fun Modifier.stepHeading(): Modifier = focusOnShow().focusable()
