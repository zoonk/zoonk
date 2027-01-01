package com.zoonk.android.feature.player.steps

import android.annotation.SuppressLint
import android.content.Context
import android.content.MutableContextWrapper
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.retain.RetainObserver
import androidx.compose.runtime.setValue
import androidx.core.text.htmlEncode
import com.zoonk.android.app.openWebPage

/**
 * The page of a video's host, which plays as it opens. Retained while the phone turns, so the video goes on where it was, and
 * destroyed once it's closed, sound included.
 */
internal class VideoPlayer(
    private val app: Context,
    video: CompanyVideo,
) : RetainObserver {
    /** The system took its process, so there's nothing left to show. */
    var isLost by mutableStateOf(false)
        private set

    /** Someone pressed the host's own button to fill the screen. This one does on its side. */
    var isTurned by mutableStateOf(false)
        private set

    private val screen = MutableContextWrapper(app)

    /** Null when this device's WebView can't open, like while the WebView app updates. */
    val view: WebView? = runCatching { WebView(screen) }.getOrNull()?.apply { open(video) }

    fun show(context: Context) {
        screen.baseContext = context
    }

    fun hide() {
        screen.baseContext = app
    }

    fun detach() {
        (view?.parent as? ViewGroup)?.removeView(view)
    }

    @SuppressLint("SetJavaScriptEnabled") // Only the players the API knows, which need their scripts to play.
    private fun WebView.open(video: CompanyVideo) {
        setBackgroundColor(Color.BLACK)
        // Wrapping its content, a WebView lays a page out with no height of its own, and the player in it would have none.
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        webViewClient =
            object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    if (!request.isForMainFrame) return request.url.scheme != "https"
                    openWebPage(screen.baseContext, request.url.toString())
                    return true
                }

                override fun onRenderProcessGone(
                    view: WebView,
                    detail: RenderProcessGoneDetail,
                ): Boolean {
                    isLost = true
                    return true
                }
            }
        webChromeClient =
            object : WebChromeClient() {
                override fun onShowCustomView(
                    view: View,
                    callback: CustomViewCallback,
                ) {
                    isTurned = !isTurned
                    // The page draws in that view until it's handed back, which it only takes once it's done asking.
                    post(callback::onCustomViewHidden)
                }

                // Without this one a WebView offers the page no full screen.
                override fun onHideCustomView() = Unit
            }
        // YouTube refuses a player whose page sends no address of its own.
        loadDataWithBaseURL("https://${video.companySlug}.zoonk.app/", page(video), "text/html", "utf-8", null)
    }

    override fun onRetained() = Unit

    override fun onEnteredComposition() = Unit

    override fun onExitedComposition() = Unit

    override fun onRetired() {
        detach()
        view?.destroy()
    }

    override fun onUnused() = onRetired()
}

private fun page(video: CompanyVideo): String {
    val address = video.url.htmlEncode()
    val title = video.title.htmlEncode()
    return """
        <!doctype html>
        <meta name="viewport" content="width=device-width">
        <meta name="referrer" content="strict-origin-when-cross-origin">
        <style>
          html, body { margin: 0; height: 100%; background: #000 }
          iframe { display: block; width: 100%; height: 100%; border: 0 }
        </style>
        <iframe src="$address" title="$title" allow="autoplay; encrypted-media; fullscreen"></iframe>
        """.trimIndent()
}
