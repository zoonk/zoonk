package com.zoonk.android.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.zoonk.android.data.ShownFailureReport
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.isAutomatedTestDevice
import com.zoonk.android.data.isEmulator
import io.sentry.Breadcrumb
import io.sentry.Sentry
import io.sentry.SentryEvent
import io.sentry.SentryLevel
import io.sentry.SentryOptions
import io.sentry.SpanDataConvention
import io.sentry.android.core.SentryAndroid
import io.sentry.protocol.Message
import io.sentry.protocol.SentrySpan
import java.util.regex.Pattern

/**
 * Starts Sentry in release builds, the only ones that name a DSN. An emulator runs a release being tested, by us or by
 * Play's Pixel robots, so it reports as "release-test"; everything else keeps Sentry's default, "production". Play's
 * other robot reports nothing: its network refuses API calls and its device is too slow to draw, which says nothing
 * about a learner's app.
 */
internal fun startErrorReporting(context: Context) {
    val emulator = isEmulator()
    if (BuildConfig.SENTRY_DSN.isEmpty() || (context.isAutomatedTestDevice() && !emulator)) return
    SentryAndroid.init(context) { options ->
        options.dsn = BuildConfig.SENTRY_DSN
        if (emulator) options.environment = "release-test"
        options.configureReporting(apiBaseUrl = BuildConfig.API_BASE_URL)
        // Also reports a hang the app recovers from, on Android 11 and later; iOS uses the same bar.
        options.nonFatalAnrSampleRate = 1.0
        options.nonFatalAnrThresholdMs = 750
        // Android 17 ends an app that goes over its memory limit, with no exception for Sentry to catch.
        options.isMemoryLimiterEnabled = true
    }
    ShownFailures.reporter = shownFailureReporter(online = context::isOnline, capture = Sentry::captureEvent)
}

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
    // Reports name no learner: PII, screenshots, view hierarchy, session replay and profiling keep Sentry's
    // off defaults and no user is set, so only the SDK's random installation id links reports.
    tracesSampleRate = 0.1
    // The SDK sends trace headers to a URL that contains a target or matches it whole as a regex,
    // so this one is a regex for the API's URLs only.
    setTracePropagationTargets(listOf("^${Pattern.quote(apiBaseUrl)}/.*"))
    // Query strings carry upload credentials, signatures and what learners search for.
    beforeBreadcrumb = SentryOptions.BeforeBreadcrumbCallback { breadcrumb, _ -> breadcrumb.apply { dropQuery() } }
    beforeSendTransaction =
        SentryOptions.BeforeSendTransactionCallback { transaction, _ -> transaction.apply { spans.forEach { it.dropQuery() } } }
}

private val queryKeys = listOf(SpanDataConvention.HTTP_QUERY_KEY, SpanDataConvention.HTTP_FRAGMENT_KEY)

private fun Breadcrumb.dropQuery() {
    queryKeys.forEach(::removeData)
    (getData(URL_KEY) as? String)?.let { setData(URL_KEY, it.withoutQuery()) }
}

private fun SentrySpan.dropQuery() {
    data = data?.minus(queryKeys)?.mapValues { (key, value) -> if (key == URL_KEY && value is String) value.withoutQuery() else value }
}

private fun String.withoutQuery() = substringBefore('#').substringBefore('?')

private const val URL_KEY = "url"
