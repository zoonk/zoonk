package com.zoonk.android.feature.certificates

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.OwnedCertificate
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch

fun EntryProviderScope<NavKey>.certificatesEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Certificates> { CertificatesScreen(app, navigator) }
    entry<AppRoute.Certificate> { route -> CertificateScreen(route.code, app, navigator) }
    entry<AppRoute.ClaimedCertificates> { route -> ClaimedCertificatesScreen(route, app, navigator) }
}

@Composable
fun ClaimedCertificatesScreen(
    route: AppRoute.ClaimedCertificates,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val code = route.codes.singleOrNull()
    if (code == null) CertificatesScreen(app, navigator, route) else CertificateScreen(code, app, navigator, route)
}

@Composable
internal fun CertificateClaimArrival(
    route: AppRoute.ClaimedCertificates?,
    shown: List<OwnedCertificate>,
    app: AppContainer,
    navigator: AppNavigator,
) {
    if (route == null) return
    val unseen = shown.filter { it.shownAt == null && it.code in route.codes }.map { it.code }
    if (unseen.isEmpty()) return

    val scope = rememberCoroutineScope()
    LifecycleResumeEffect(route, unseen, navigator.currentRoute) {
        if (navigator.currentRoute == route) {
            unseen.forEach { code ->
                if (!app.certificates.isClosed(code)) scope.launch(start = CoroutineStart.UNDISPATCHED) { app.certificates.markShown(code) }
            }
        }
        onPauseOrDispose {}
    }
}
