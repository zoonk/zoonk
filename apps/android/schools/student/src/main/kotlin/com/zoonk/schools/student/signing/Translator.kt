package com.zoonk.schools.student.signing

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * A country's translator into its sign language, which is somebody else's program. It runs in a frame with no origin, inside a page
 * of ours that holds nothing, so it can't read who's signed in or anything else of the app. It gets words and says how it's going.
 */
internal class Translator private constructor(
    val view: WebView,
) {
    enum class State { Loading, Signing, Failed }

    var state by mutableStateOf(State.Loading)
        private set

    /** They closed it from its own button. */
    var isClosed by mutableStateOf(false)
        private set

    private var words: String? = null
    private var replies: JavaScriptReplyProxy? = null

    fun sign(next: String) {
        words = next
        isClosed = false
        send()
    }

    fun giveUp() {
        if (state == State.Loading) state = State.Failed
    }

    fun close() = view.destroy()

    @SuppressLint("RequiresFeature") // A reply proxy exists only once the listener, added after the feature check, got a message.
    private fun send() {
        words?.let { replies?.postMessage(it) }
    }

    private fun hear(news: String) {
        when (news) {
            "loaded" -> send()
            "signing" -> state = State.Signing
            "failed" -> state = State.Failed
            "closed" -> isClosed = true
        }
    }

    companion object {
        private const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN
        private const val ORIGIN = "https://$HOST"

        /** Null when this device's WebView can't hold it, like while the WebView app updates. */
        @SuppressLint("SetJavaScriptEnabled") // The page around it runs only its own script.
        fun open(
            context: Context,
            page: String,
        ): Translator? {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return null
            val view = runCatching { WebView(context) }.getOrNull() ?: return null
            val translator = Translator(view)
            val assets =
                WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context)).build()
            view.setBackgroundColor(Color.TRANSPARENT)
            view.settings.apply {
                javaScriptEnabled = true
                allowFileAccess = false
                allowContentAccess = false
            }
            view.webViewClient =
                object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest,
                    ): WebResourceResponse? = assets.shouldInterceptRequest(request.url)

                    // It never leads out of itself.
                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest,
                    ) = true

                    override fun onRenderProcessGone(
                        view: WebView,
                        detail: RenderProcessGoneDetail,
                    ): Boolean {
                        translator.state = State.Failed
                        return true
                    }
                }
            WebViewCompat.addWebMessageListener(view, "zoonkSigning", setOf(ORIGIN)) { _, message, _, isMainFrame, replies ->
                if (!isMainFrame) return@addWebMessageListener
                translator.replies = replies
                message.data?.let(translator::hear)
            }
            view.loadUrl("$ORIGIN/assets/signing/$page")
            return translator
        }
    }
}
