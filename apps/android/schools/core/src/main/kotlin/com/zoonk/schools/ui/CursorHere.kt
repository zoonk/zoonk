package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester

/** The one field a step or a sheet is for has the cursor as it opens, with the keyboard up (the web's `autoFocus`). */
@Composable
fun Modifier.cursorHere(): Modifier {
    val field = remember { FocusRequester() }
    LaunchedEffect(field) { field.requestFocus() }
    return focusRequester(field)
}
