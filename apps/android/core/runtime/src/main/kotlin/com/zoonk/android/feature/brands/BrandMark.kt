package com.zoonk.android.feature.brands

/**
 * Who a brand is on a screen: its name beside its own icon, or its initials on its [color] (`#rrggbb`). One Zoonk wrote about on its
 * own ([ownPage] false) keeps quiet letters, so it never looks like the company's own mark.
 */
data class BrandMark(
    val name: String,
    val logo: String? = null,
    val color: String? = null,
    val ownPage: Boolean = true,
    /** The website the company proved is its own. It writes its own name, so this shows wherever someone decides to trust it. */
    val website: String? = null,
) {
    /** What stands in for a logo it doesn't have, as main's `toInitials`. */
    fun initials(count: Int): String =
        name
            .split(WORD_BREAKS)
            .mapNotNull { word ->
                val start = word.indexOfFirst(Char::isLetterOrDigit).takeIf { it >= 0 } ?: return@mapNotNull null
                String(Character.toChars(word.codePointAt(start)))
            }.take(count)
            .joinToString("")
            .uppercase()

    private companion object {
        val WORD_BREAKS = Regex("[\\s\\-_/]+")
    }
}
