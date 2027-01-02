package com.zoonk.android.feature.onboarding

import java.net.URI
import java.net.URISyntaxException

/** Core's `MAX_GOAL_PROMPT_LENGTH`: the most a goal's words hold. */
const val MAX_GOAL_LENGTH = 2000

/** Core's `PASTE_AS_MATERIAL_LENGTH`: a paste this long, or one that would take a goal past its limit, is material. */
const val PASTE_AS_MATERIAL_LENGTH = 1000

/** The most text one piece of pasted material holds; the API refuses more whole. */
const val MAX_PASTED_TEXT_LENGTH = 200_000

/** What a paste into a goal box becomes: words in the box, a link to read, or text to read. */
sealed interface PastedMaterial {
    data object Inline : PastedMaterial

    /** [fits] says whether the address, kept as words, fits in the goal's words whole. */
    data class Link(
        val url: String,
        val fits: Boolean = true,
    ) : PastedMaterial

    data class Text(
        val text: String,
    ) : PastedMaterial
}

/**
 * Main's `toPastedMaterial`: a lone link becomes a link to read, and a long paste becomes text to read, so nothing is cut
 * at the goal's limit. [wordsLength] and [selectionLength] are what the box holds and what the paste replaces.
 */
fun pastedMaterial(
    pasted: String,
    selectionLength: Int,
    wordsLength: Int,
): PastedMaterial {
    val after = wordsLength - selectionLength + pasted.length
    webLink(pasted)?.let { return PastedMaterial.Link(it, fits = after <= MAX_GOAL_LENGTH) }
    val text = pasted.trim()
    return if (text.isNotEmpty() && (text.length >= PASTE_AS_MATERIAL_LENGTH || after > MAX_GOAL_LENGTH)) {
        PastedMaterial.Text(text)
    } else {
        PastedMaterial.Inline
    }
}

/** The most a pasted text's name holds, as core's `MAX_GOAL_TITLE_LENGTH`. */
const val MAX_PASTED_TITLE_LENGTH = 120

/**
 * Every character that ends a line. A document's text, copied and committed by a keyboard, can end its paragraphs with
 * U+2029 or its lines with U+2028, which `lineSequence` doesn't split on.
 */
private val LINE_ENDS = charArrayOf('\n', '\r', '\u000B', '\u000C', '\u0085', '\u2028', '\u2029')

/** A pasted text is named by its first line that has words, cut at a word with "…" when it's longer than a name. */
fun pastedTitle(text: String): String {
    val line =
        text
            .split(*LINE_ENDS)
            .firstOrNull { it.isNotBlank() }
            ?.trim()
            .orEmpty()
    if (line.length <= MAX_PASTED_TITLE_LENGTH) return line
    val room = line.take(MAX_PASTED_TITLE_LENGTH - 1)
    val word = room.lastIndexOf(' ')
    return (if (word > 0) room.take(word) else room).trimEnd() + "…"
}

/** The paste, trimmed, when it's one http or https address and nothing else. */
fun webLink(pasted: String): String? {
    val url = pasted.trim()
    if (url.isEmpty() || url.any(Char::isWhitespace)) return null
    val uri =
        try {
            URI(url)
        } catch (e: URISyntaxException) {
            return null
        }
    val scheme = uri.scheme?.lowercase()
    return url.takeIf { (scheme == "http" || scheme == "https") && !uri.host.isNullOrEmpty() }
}

/** A link's host, as its chip names it before the page's title is read. */
fun linkHost(url: String): String =
    try {
        URI(url).host
    } catch (e: URISyntaxException) {
        null
    } ?: url
