package com.zoonk.android.feature.certificates

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.value
import com.zoonk.android.feature.subscription.SubscribeGateSheet
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.api.models.OwnedCertificate
import kotlinx.coroutines.launch

/**
 * Main's `/certificates`: every certificate the learner earned, newest first, each opening its page,
 * where one that needs a subscription shows the gate.
 */
@Composable
fun CertificatesScreen(
    app: AppContainer,
    navigator: AppNavigator,
    claim: AppRoute.ClaimedCertificates? = null,
) {
    val resource = app.certificates.certificates
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    val listed = state.value.orEmpty()
    CertificateClaimArrival(claim, listed, app, navigator)
    val empty = state.hasContent && listed.isEmpty()

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.certificates_title), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        columnWidth = DETAIL_PAGE_WIDTH,
        bottomBar =
            if (empty) {
                {
                    TaskActions { main ->
                        Button(onClick = { navigator.showRoot(AppTab.Today) }, modifier = main) {
                            Text(stringResource(R.string.certificates_continue_learning))
                        }
                    }
                }
            } else {
                null
            },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (state) {
                is LoadState.Loaded, LoadState.Empty -> {
                    BeforeFold { beforeFold ->
                        val list = rememberLazyListState()
                        TrackBarEdge(list)
                        LazyColumn(beforeFold.centeredColumn(DETAIL_PAGE_WIDTH), list, pagePadding()) {
                            certificates(app, navigator, listed)
                        }
                    }
                }

                is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.certificates(
    app: AppContainer,
    navigator: AppNavigator,
    certificates: List<OwnedCertificate>,
) {
    item(key = "header", contentType = "header") {
        Text(stringResource(R.string.certificates_title), Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
    }

    if (certificates.isEmpty()) {
        item(key = "empty", contentType = "empty") { Empty() }
        return
    }

    items(certificates, key = { it.code }, contentType = { "certificate" }) { certificate ->
        var gated by rememberSaveable { mutableStateOf(false) }
        Column(Modifier.bleed(LIST_ITEM_INSET).padding(top = if (certificate == certificates.first()) 16.dp else 0.dp)) {
            if (certificate != certificates.first()) ListDivider()
            CertificateRow(app, certificate) {
                if (certificate.locked) gated = true else navigator.open(AppRoute.Certificate(certificate.code))
            }
        }
        if (gated) {
            SubscribeGateSheet(
                stringResource(R.string.certificates_gate_title),
                onSubscribe = { navigator.open(AppRoute.Subscription) },
                onDismiss = { gated = false },
            )
        }
    }
}

/** Main's `CertificateItem`: its thumbnail (a blank sheet while it needs a subscription), its name, and its level and date. */
@Composable
private fun CertificateRow(
    app: AppContainer,
    certificate: OwnedCertificate,
    onOpen: () -> Unit,
) {
    val name = certificate.naming

    ListRow(
        headline = { Text(name.rowName()) },
        onClick = onOpen,
        supporting = { Text(name.rowLine()) },
        leading = {
            if (name.locked) {
                BlankCertificate(name, Modifier.width(THUMB_WIDTH), corner = THUMB_CORNER, compact = true)
            } else {
                CertificatePicture(
                    certificate.pictureUrl,
                    app.images,
                    contentDescription = null,
                    Modifier.width(THUMB_WIDTH),
                    corner = THUMB_CORNER,
                )
            }
        },
    )
}

@Composable
private fun Empty() {
    Column(Modifier.fillMaxWidth().padding(top = 32.dp)) {
        Text(
            stringResource(R.string.certificates_empty_title),
            Modifier.semantics { heading() }.padding(bottom = 8.dp),
            style = MaterialTheme.typography.titleMedium,
        )
        CertificateRequirements()
    }
}

/** Main's `CertificateRequirements`: what earns a certificate, also over the gate of someone logged out. */
@Composable
fun CertificateRequirements() {
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        ListRow(
            headline = { Text(stringResource(R.string.certificates_finish)) },
            leading = { MarkIcon(R.drawable.ic_flag) },
        )
        ListDivider()
        ListRow(
            headline = { Text(stringResource(R.string.certificates_study)) },
            leading = { MarkIcon(R.drawable.ic_contrast) },
        )
        ListDivider()
        ListRow(
            headline = { Text(stringResource(R.string.certificates_challenges)) },
            leading = { MarkIcon(R.drawable.ic_crown) },
        )
    }
}

/** Main's `w-18` thumbnail, its sheet's corners `rounded-[4px]`. */
private val THUMB_WIDTH = 72.dp
private val THUMB_CORNER = 4.dp
