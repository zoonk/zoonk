package com.zoonk.android.feature.certificates

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.subscription.SubscribeGateSheet

/** A certificate that needs a subscription, tried from the list or the award moment: the gate in a sheet; closing it goes back. */
@Composable
fun CertificateGateSheet(
    onSubscribe: () -> Unit,
    onDismiss: () -> Unit,
) {
    SubscribeGateSheet(stringResource(R.string.certificates_gate_title), onSubscribe, onDismiss)
}
