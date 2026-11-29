package com.zoonk.android.ui.code

/** [code] colored in [language] by the catalog this build ships, as a listing colors it before any refresh. */
fun highlightCode(
    code: String,
    language: String?,
): List<List<CodeToken>> = highlightCode(code, CodeSyntax.Bundled.scanner(language))
