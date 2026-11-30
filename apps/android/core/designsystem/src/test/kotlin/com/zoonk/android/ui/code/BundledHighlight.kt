package com.zoonk.android.ui.code

fun highlightCode(
    code: String,
    language: String?,
): List<List<CodeToken>> = highlightCode(code, CodeSyntax.Bundled.scanner(language))
