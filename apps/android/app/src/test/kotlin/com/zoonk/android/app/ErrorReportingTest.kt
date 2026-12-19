package com.zoonk.android.app

import com.zoonk.android.data.ShownFailureReport
import io.sentry.Breadcrumb
import io.sentry.Hint
import io.sentry.SentryEvent
import io.sentry.SentryLevel
import io.sentry.SentryOptions
import io.sentry.SpanId
import io.sentry.SpanStatus
import io.sentry.protocol.SentryId
import io.sentry.protocol.SentrySpan
import io.sentry.protocol.SentryTransaction
import io.sentry.protocol.TransactionInfo
import io.sentry.protocol.User
import io.sentry.util.PropagationTargetsUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ErrorReportingTest {
    private val options = SentryOptions().apply { configureReporting(apiBaseUrl = "https://api.zoonk.com") }

    @Test
    fun breadcrumbsKeepThePathWithoutTheQueryOrFragment() {
        val request = Breadcrumb.http("https://api.zoonk.com/v1/search?q=fractions&token=secret#top", "GET", 200)
        assertEquals(mapOf("url" to "https://api.zoonk.com/v1/search", "method" to "GET", "status_code" to 200), sent(request)?.data)

        val clip = Breadcrumb().apply { setData("url", "https://files.example.com/clip.mp3?signature=secret#t=1") }
        assertEquals(mapOf("url" to "https://files.example.com/clip.mp3"), sent(clip)?.data)
    }

    @Test
    fun spansKeepThePathWithoutTheQueryOrFragment() {
        val request =
            span(
                "url" to "https://api.zoonk.com/v1/search",
                "http.query" to "q=fractions&token=secret",
                "http.fragment" to "top",
                "http.response.status_code" to 200,
            )
        val clip = span("url" to "https://files.example.com/clip.mp3?signature=secret#t=1")
        val transaction = SentryTransaction("MainActivity", 0.0, 1.0, listOf(request, clip), mutableMapOf(), TransactionInfo("component"))

        assertEquals(
            listOf(
                mapOf("url" to "https://api.zoonk.com/v1/search", "http.response.status_code" to 200),
                mapOf("url" to "https://files.example.com/clip.mp3"),
            ),
            sent(transaction)?.spans?.map { it.data },
        )
    }

    @Test
    fun traceHeadersGoOnlyToTheApi() {
        val targets = options.tracePropagationTargets
        assertTrue(PropagationTargetsUtils.contain(targets, "https://api.zoonk.com/v1/me"))
        assertFalse(PropagationTargetsUtils.contain(targets, "https://api.zoonk.com.example.com/v1/me"))
        assertFalse(PropagationTargetsUtils.contain(targets, "https://files.example.com/a.png?from=https://api.zoonk.com/v1"))
    }

    @Test
    fun aShownFailureIsOneWarningGroupedByKindAndScreenAsMainSendsIt() {
        val captured = mutableListOf<SentryEvent>()
        val report = shownFailureReporter(online = { true }, capture = { captured += it })

        report(ShownFailureReport("a change that didn't save", "plan", 400, "VALIDATION_ERROR", "POST /v1/goals"))
        report(
            ShownFailureReport(
                "content that didn't load",
                "start",
                operation = "GET /v1/me/summary",
                cause = "MissingFieldException",
                reason = "missing rebuild",
            ),
        )

        val (refused, unreadable) = captured
        assertEquals("A learner was shown: a change that didn't save", refused.message?.message)
        assertEquals(SentryLevel.WARNING, refused.level)
        assertEquals(listOf("shown-failure", "a change that didn't save", "plan"), refused.fingerprints)
        assertEquals(
            mapOf(
                "failure.route" to "/plan",
                "failure.status" to "400",
                "failure.code" to "VALIDATION_ERROR",
                "failure.operation" to "POST /v1/goals",
            ),
            refused.tags,
        )
        assertEquals(
            mapOf("failure.route" to "/start", "failure.operation" to "GET /v1/me/summary", "failure.cause" to "MissingFieldException"),
            unreadable.tags,
        )
        assertEquals("missing rebuild", unreadable.getExtra("failure.reason"))
    }

    @Test
    fun aReportNamesItsAccountByTheIdAlone() {
        val event =
            SentryEvent().apply {
                user =
                    User().apply {
                        id = "account-7"
                        email = "learner@example.com"
                        username = "learner"
                        ipAddress = "203.0.113.7"
                    }
            }
        val user = options.beforeSend?.execute(event, Hint())?.user
        assertEquals("account-7", user?.id)
        assertEquals(listOf(null, null, null), listOf(user?.email, user?.username, user?.ipAddress))
    }

    @Test
    fun aShownFailureWhileOfflineSendsNothing() {
        val captured = mutableListOf<SentryEvent>()
        shownFailureReporter(online = { false }, capture = { captured += it })(ShownFailureReport("a change that didn't save", "plan"))
        assertEquals(emptyList<SentryEvent>(), captured)
    }

    private fun sent(breadcrumb: Breadcrumb) =
        options.beforeBreadcrumb.let { if (it == null) breadcrumb else it.execute(breadcrumb, Hint()) }

    private fun sent(transaction: SentryTransaction) =
        options.beforeSendTransaction.let { if (it == null) transaction else it.execute(transaction, Hint()) }

    private fun span(vararg data: Pair<String, Any>) =
        SentrySpan(
            0.0,
            1.0,
            SentryId(),
            SpanId(),
            null,
            "http.client",
            null,
            SpanStatus.OK,
            null,
            mutableMapOf(),
            mutableMapOf(),
            mutableMapOf(*data),
        )
}
