package com.zoonk.android.ui.code

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.code.CodeLanguageStore
import com.zoonk.android.feature.activities.code.CodeLanguages

/** The app's code language catalog; the shell provides the container's, and without one listings color by the bundled catalog. */
val LocalCodeLanguages = staticCompositionLocalOf<CodeLanguageStore?> { null }

/** The catalog code colors by now: the server's once it answers, the bundled one until then or without it. */
@Composable
fun currentCodeLanguages(): CodeLanguages =
    LocalCodeLanguages.current
        ?.catalog
        ?.collectAsStateWithLifecycle()
        ?.value
        ?.value ?: CodeLanguages.Bundled

/**
 * How code in [language] colors: a step's language id or a fence's name, or null for a fence with none. A name the
 * catalog doesn't know colors with the conservative fallback and asks the server for a newer catalog once.
 */
@Composable
fun rememberCodeScanner(language: String?): CodeScanner {
    val store = LocalCodeLanguages.current
    val catalog = currentCodeLanguages()
    val unknown = language?.takeIf { catalog.find(it) == null }

    if (store != null && unknown != null) {
        LaunchedEffect(store, unknown) { store.noteUnknown(unknown) }
    }

    return remember(catalog, language) { CodeSyntax.of(catalog).scanner(language) }
}

/** [code]'s lines as [highlightCode] colors them in [language]. */
@Composable
fun rememberHighlightedCode(
    code: String,
    language: String?,
): List<List<CodeToken>> {
    val scanner = rememberCodeScanner(language)
    return remember(code, scanner) { highlightCode(code, scanner) }
}
