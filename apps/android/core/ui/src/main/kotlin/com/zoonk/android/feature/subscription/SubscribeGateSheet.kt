package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.scaffold.pagePadding

/** Something tried from a list that needs a subscription: the gate in a sheet, and closing it goes back. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubscribeGateSheet(
    title: String,
    onSubscribe: () -> Unit,
    onDismiss: () -> Unit,
    line: String? = null,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        TrackShown(AnalyticsEvent.SubscriptionGateShown)
        SubscribeGate(
            title = title,
            onSubscribe = onSubscribe,
            line = line,
            modifier = Modifier.padding(pagePadding()).navigationBarsPadding(),
        )
    }
}
