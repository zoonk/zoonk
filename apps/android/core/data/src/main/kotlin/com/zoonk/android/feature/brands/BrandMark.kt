package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandKind
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequestCompany
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowableBrand
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.NamedOpeningCompany
import com.zoonk.api.models.SharedCompany

/**
 * What draws a brand beside its name: its own icon, or its initials on its [color] (`#rrggbb`). One Zoonk wrote about on its
 * own ([ownPage] false) keeps quiet letters, so it never looks like the company's own mark.
 */
data class BrandMark(
    val name: String,
    val logo: String? = null,
    val color: String? = null,
    val ownPage: Boolean = true,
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

/** Every other kind, one this build doesn't know included, is drawn as Zoonk's own page. */
val BrandKind.isCompany: Boolean get() = this == BrandKind.COMPANY

val BrandSummary.mark get() = BrandMark(name, logo, color, kind.isCompany)

val BrandProfile.mark get() = BrandMark(name, logo, color, kind.isCompany)

val FollowedBrand.mark get() = BrandMark(name, logo, color, kind.isCompany)

val FollowableBrand.mark get() = BrandMark(name, logo, color, kind.isCompany)

val LearnerSummaryCompany.mark get() = BrandMark(name, logo, color)

val BrandRequestCompany.mark get() = BrandMark(name, logo, color)

val NamedOpeningCompany.mark get() = BrandMark(name, logo, color)

val SharedCompany.mark get() = BrandMark(name, logo, color)
