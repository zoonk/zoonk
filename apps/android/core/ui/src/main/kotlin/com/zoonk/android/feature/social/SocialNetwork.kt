package com.zoonk.android.feature.social

import androidx.annotation.DrawableRes
import androidx.core.net.toUri
import com.zoonk.android.R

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

/** Its network's own mark, or a globe. */
@DrawableRes
fun linkIcon(url: String): Int = SocialNetwork.of(url)?.icon ?: R.drawable.ic_language
