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

/** It runs its own page and takes requests there. A kind this build doesn't know may not, so its mark keeps quiet letters. */
val BrandKind.isCompany: Boolean get() = this == BrandKind.COMPANY

/** Zoonk wrote its page. Said of no other kind, one this build doesn't know included. */
val BrandKind.isByZoonk: Boolean get() = this == BrandKind.ZOONK

val BrandSummary.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val BrandProfile.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val FollowedBrand.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val FollowableBrand.mark get() = BrandMark(name, logo, color, kind.isCompany, domain)

val LearnerSummaryCompany.mark get() = BrandMark(name, logo, color)

val BrandRequestCompany.mark get() = BrandMark(name, logo, color, website = domain)

val NamedOpeningCompany.mark get() = BrandMark(name, logo, color, website = domain)

val SharedCompany.mark get() = BrandMark(name, logo, color)
