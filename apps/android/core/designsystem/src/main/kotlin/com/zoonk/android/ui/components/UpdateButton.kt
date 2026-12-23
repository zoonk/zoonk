package com.zoonk.android.ui.components

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.openStoreListing
import com.zoonk.android.feature.update.LocalAppUpdates
import kotlinx.coroutines.flow.MutableStateFlow

/**
 * "Update" on every screen this build can't show, only once the store says it has a newer build for this device. The store is
 * asked as the screen appears and as the app returns to it. The button's room is there from the start, so the answer moves
 * nothing. Filled when it's [isMain], a page's main action.
 */
@Composable
fun UpdateButton(
    modifier: Modifier = Modifier,
    isMain: Boolean = false,
) {
    val context = LocalContext.current
    val updates = LocalAppUpdates.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val isOffered by remember(updates) { updates?.isOffered ?: MutableStateFlow(false) }.collectAsStateWithLifecycle()

    LaunchedEffect(updates, lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { updates?.askStore() } }

    val button = modifier.keepsRoom(isShown = isOffered)
    val label = @Composable { Text(stringResource(R.string.player_update_app)) }

    if (isMain) {
        Button(onClick = { openStoreListing(context) }, modifier = button) { label() }
    } else {
        OutlinedButton(onClick = { openStoreListing(context) }, modifier = button) { label() }
    }
}

/** Measured but not placed unless [isShown], so it holds its room, draws nothing and takes no tap, and TalkBack finds nothing there. */
fun Modifier.keepsRoom(isShown: Boolean): Modifier =
    then(if (isShown) Modifier else Modifier.clearAndSetSemantics {}).layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) { if (isShown) placeable.place(0, 0) }
    }
