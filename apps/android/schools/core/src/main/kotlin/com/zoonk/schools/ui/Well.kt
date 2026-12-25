package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp

/** The web's `bg-muted/60`: a soft gray, with no line, for one thing set apart on a page. */
@Composable
fun Modifier.well(corner: Dp): Modifier =
    background(MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.6f), RoundedCornerShape(corner))
