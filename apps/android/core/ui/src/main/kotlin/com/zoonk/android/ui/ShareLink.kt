package com.zoonk.android.ui

import android.content.Context
import android.content.Intent

/** The system's share sheet with a page's address, under the page's [title] when it has one to show. */
fun Context.shareLink(
    url: String,
    title: String? = null,
) {
    val send =
        Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TITLE, title)
            putExtra(Intent.EXTRA_TEXT, url)
        }
    startActivity(Intent.createChooser(send, null))
}
