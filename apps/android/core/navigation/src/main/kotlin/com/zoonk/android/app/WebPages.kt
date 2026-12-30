package com.zoonk.android.app

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri
import com.zoonk.android.R

private val OPENABLE_SCHEMES = setOf("http", "https", "mailto")

/**
 * Lesson text and sources come from AI and research, so a link in them can name any scheme: only web
 * pages and email open, never a call, a message or another app.
 */
internal fun mayOpenLink(url: String): Boolean = url.substringBefore(':', "").lowercase() in OPENABLE_SCHEMES

/** Opens a web page in a Custom Tab and an email address in its own app; false when nothing on the phone opens it. */
private fun launchWebPage(
    context: Context,
    url: String,
): Boolean {
    val uri = url.toUri()

    return try {
        if (uri.scheme == "http" || uri.scheme == "https") {
            CustomTabsIntent.Builder().build().launchUrl(context, uri)
        } else {
            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
        }
        true
    } catch (_: ActivityNotFoundException) {
        false
    }
}

/**
 * Opens a link it may open, or says nothing on the phone can: a toast, the platform's own answer to
 * that, shows over any sheet or dialog the link sits in.
 */
fun openWebPage(
    context: Context,
    url: String,
) {
    if (mayOpenLink(url) && !launchWebPage(context, url)) Toast.makeText(context, R.string.web_page_unavailable, Toast.LENGTH_LONG).show()
}

/** A page, a phone number or an address to write to: what a company's own button on its lesson may open. */
private val PRODUCT_SCHEMES = setOf("https", "mailto", "tel")

/** Opens a company's button into its product: its page in the browser, or the phone or the mail app ready to call or write. */
fun openProduct(
    context: Context,
    url: String,
) {
    if (url.substringBefore(':', "").lowercase() !in PRODUCT_SCHEMES) return
    val uri = url.toUri()
    try {
        context.startActivity(Intent(if (uri.scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW, uri))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(context, R.string.web_page_unavailable, Toast.LENGTH_LONG).show()
    }
}

/**
 * Opens a web page in whatever browses the web, never in an app that claims its address: ours would only be asked again. Android
 * 14 and earlier can hand us an address the site's list no longer names.
 */
fun openInBrowser(
    context: Context,
    url: String,
) {
    val uri = url.toUri()
    if (uri.scheme != "https" && uri.scheme != "http") return
    val page = Intent(Intent.ACTION_VIEW, uri)
    page.selector = Intent(Intent.ACTION_VIEW, Uri.fromParts("https", "", null)).addCategory(Intent.CATEGORY_BROWSABLE)
    try {
        context.startActivity(page)
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(context, R.string.web_page_unavailable, Toast.LENGTH_LONG).show()
    }
}

private const val STORE_PACKAGE = "com.zoonk"
private const val PLAY_STORE = "com.android.vending"

/** Zoonk's listing in the Play Store app, to update the app; on the web where the phone has no Play Store. */
fun openStoreListing(context: Context) {
    val listing = Intent(Intent.ACTION_VIEW, "market://details?id=$STORE_PACKAGE".toUri()).setPackage(PLAY_STORE)
    try {
        context.startActivity(listing)
    } catch (_: ActivityNotFoundException) {
        openWebPage(context, "https://play.google.com/store/apps/details?id=$STORE_PACKAGE")
    }
}
