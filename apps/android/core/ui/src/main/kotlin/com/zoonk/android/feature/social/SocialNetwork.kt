package com.zoonk.android.feature.social

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.glyphScale

/** Main's `getSocialNetwork`: the networks a page's links are drawn by, each by its own mark. */
enum class SocialNetwork(
    val label: String,
    @param:DrawableRes val icon: Int,
    private vararg val hosts: String,
) {
    Facebook("Facebook", R.drawable.ic_brand_facebook, "facebook.com", "fb.com"),
    GitHub("GitHub", R.drawable.ic_brand_github, "github.com"),
    Instagram("Instagram", R.drawable.ic_brand_instagram, "instagram.com"),
    LinkedIn("LinkedIn", R.drawable.ic_brand_linkedin, "linkedin.com"),
    Reddit("Reddit", R.drawable.ic_brand_reddit, "reddit.com"),
    Threads("Threads", R.drawable.ic_brand_threads, "threads.net", "threads.com"),
    TikTok("TikTok", R.drawable.ic_brand_tiktok, "tiktok.com"),
    X("X", R.drawable.ic_brand_x, "x.com", "twitter.com"),
    YouTube("YouTube", R.drawable.ic_brand_youtube, "youtube.com", "youtu.be"),
    ;

    companion object {
        /** The network [url] is on, at its own address or one of its languages' (`de.linkedin.com`). */
        fun of(url: String): SocialNetwork? {
            val host = url.toUri().host?.lowercase() ?: return null
            return entries.find { network -> network.hosts.any { host == it || host.endsWith(".$it") } }
        }
    }
}

/** The network an address is on, or its site for any other. */
fun linkName(url: String): String =
    SocialNetwork.of(url)?.label ?: url
        .toUri()
        .host
        ?.removePrefix("www.") ?: url

/**
 * The logo of the network an address is on, or a globe for any other site. A logo fills its drawing and the globe leaves
 * a margin in its own, so the logo gets that margin and looks no larger beside it. Not at the start, where [MarkIcon]
 * trims the globe's.
 */
@Composable
fun LinkIcon(
    url: String,
    size: Dp,
    tint: Color = LocalContentColor.current,
) {
    val network = SocialNetwork.of(url)
    if (network == null) {
        MarkIcon(R.drawable.ic_language, size = size, tint = tint)
    } else {
        val margin = size * GLOBE_MARGIN
        val room = margin * glyphScale()
        MarkIcon(network.icon, Modifier.padding(top = room, end = room, bottom = room), size - margin * 2, tint)
    }
}

/** On each side of the globe, of its drawing's width. */
private const val GLOBE_MARGIN = 1f / 12
