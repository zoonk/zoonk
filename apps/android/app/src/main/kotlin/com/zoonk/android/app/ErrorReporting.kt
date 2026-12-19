package com.zoonk.android.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.ShownFailureReport
import com.zoonk.android.data.ShownFailures
import io.sentry.Breadcrumb
import io.sentry.Sentry
import io.sentry.SentryEvent
import io.sentry.SentryLevel
import io.sentry.SentryOptions
import io.sentry.SpanDataConvention
import io.sentry.android.core.SentryAndroid
import io.sentry.protocol.Message
import io.sentry.protocol.SentrySpan
import io.sentry.protocol.User
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import java.util.regex.Pattern

/** Starts Sentry in release builds, the only ones that name a DSN. */
internal fun startErrorReporting(context: Context) {
    if (BuildConfig.SENTRY_DSN.isEmpty()) return
    SentryAndroid.init(context) { options ->
        options.dsn = BuildConfig.SENTRY_DSN
        options.configureReporting(apiBaseUrl = BuildConfig.API_BASE_URL)
    }
    ShownFailures.reporter = shownFailureReporter(online = context::isOnline, capture = Sentry::captureEvent)
}

/** Reports name the signed-in account, a guest's included, and none once the learner signs out. */
internal fun CoroutineScope.reportAccount(sessions: Flow<SessionState>) {
    if (BuildConfig.SENTRY_DSN.isEmpty()) return
    launch {
        sessions
            .map { (it as? SessionState.SignedIn)?.session?.accountId }
            .distinctUntilChanged()
            .collect { id -> Sentry.setUser(id?.let(::accountUser)) }
    }
}

private fun accountUser(id: String) = User().apply { this.id = id }

/** As main's `reportShownFailure`: nothing while offline, else one event that Sentry groups by kind and screen. */
internal fun shownFailureReporter(
    online: () -> Boolean,
    capture: (SentryEvent) -> Unit,
): (ShownFailureReport) -> Unit = { report -> if (online()) capture(report.event()) }

internal fun ShownFailureReport.event(): SentryEvent =
    SentryEvent().apply {
        message = Message().apply { message = "A learner was shown: $kind" }
        level = SentryLevel.WARNING
        fingerprints = listOf("shown-failure", kind, screen)
        setTag("failure.route", "/$screen")
        status?.let { setTag("failure.status", it.toString()) }
        code?.let { setTag("failure.code", it) }
        operation?.let { setTag("failure.operation", it) }
        cause?.let { setTag("failure.cause", it) }
        reason?.let { setExtra("failure.reason", it) }
    }

private fun Context.isOnline(): Boolean {
    val connectivity = getSystemService(ConnectivityManager::class.java) ?: return true
    val network = connectivity.activeNetwork ?: return false
    return connectivity.getNetworkCapabilities(network)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
}

internal fun SentryOptions.configureReporting(apiBaseUrl: String) {
    // PII, screenshots, view hierarchy, session replay and profiling keep Sentry's off defaults. As on the web,
    // a report names its account by the opaque id alone, or by the SDK's random installation id while signed out.
    beforeSend = SentryOptions.BeforeSendCallback { event, _ -> event.apply { user = user?.id?.let(::accountUser) } }
    tracesSampleRate = 0.1
    // The SDK sends trace headers to a URL that contains a target or matches it whole as a regex,
    // so this one is a regex for the API's URLs only.
    setTracePropagationTargets(listOf("^${Pattern.quote(apiBaseUrl)}/.*"))
    // As on the web, a request keeps only its origin: a query carries upload credentials, signatures and searches,
    // and a path can carry what a learner typed, such as a username being checked.
    beforeBreadcrumb = SentryOptions.BeforeBreadcrumbCallback { breadcrumb, _ -> breadcrumb.apply { keepOrigins() } }
    beforeSendTransaction =
        SentryOptions.BeforeSendTransactionCallback { transaction, _ -> transaction.apply { spans.replaceAll { it.withOrigins() } } }
}

private val queryKeys = listOf(SpanDataConvention.HTTP_QUERY_KEY, SpanDataConvention.HTTP_FRAGMENT_KEY)

private fun Breadcrumb.keepOrigins() {
    queryKeys.forEach(::removeData)
    (getData(URL_KEY) as? String)?.let { setData(URL_KEY, it.toOrigins()) }
}

/** A span's description can't be changed in place, such as OkHttp's "GET <url>". */
private fun SentrySpan.withOrigins() =
    SentrySpan(
        startTimestamp,
        timestamp,
        traceId,
        spanId,
        parentSpanId,
        op,
        description?.toOrigins(),
        status,
        origin,
        tags,
        measurements,
        data?.minus(queryKeys)?.mapValues { (_, value) -> if (value is String) value.toOrigins() else value },
    ).also { it.unknown = unknown }

private val URL_PATTERN = Regex("""(https?://[^/?#\s]+)\S*""")

private fun String.toOrigins() = replace(URL_PATTERN, "$1")

private const val URL_KEY = "url"
