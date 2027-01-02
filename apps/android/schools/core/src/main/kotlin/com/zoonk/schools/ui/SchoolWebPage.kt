package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import com.zoonk.android.app.openWebPage
import com.zoonk.android.ui.format.currentLocale

/** Opens one of the school's pages on the web in the browser, in the app's language. */
@Composable
fun rememberOpenSchoolPage(): (path: String) -> Unit = rememberOpenPageOf("https://schools.zoonk.com")

/** Opens a page of the account's, which is a learner's too. */
@Composable
fun rememberOpenAccountPage(): (path: String) -> Unit = rememberOpenPageOf("https://www.zoonk.com")

@Composable
private fun rememberOpenPageOf(site: String): (path: String) -> Unit {
    val context = LocalContext.current
    val language = currentLocale().language
    return { path -> openWebPage(context, "$site${if (language == "en") "" else "/$language"}/$path") }
}
