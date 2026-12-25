package com.zoonk.android.feature.practice

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.connectionState

@Composable
fun rememberOffline(onReconnect: (() -> Unit)? = null): Boolean {
    val context = LocalContext.current
    val connection = remember(context) { connectionState(context) }
    val online by connection.collectAsStateWithLifecycle(initialValue = null)
    val retry by rememberUpdatedState(onReconnect)
    val previous = remember { Connection() }
    LaunchedEffect(online) {
        val wasOffline = previous.offline
        previous.offline = online == false
        if (wasOffline && online == true) retry?.invoke()
    }
    return online == false
}

private class Connection(
    var offline: Boolean = false,
)
