package com.zoonk.android.feature.people

import com.zoonk.android.data.MutationResult
import com.zoonk.api.models.OwnPageChange
import kotlinx.datetime.LocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** How a change to one's own page went. */
sealed interface PageOutcome {
    data object Saved : PageOutcome

    /** Words others would read didn't pass: these [texts], in the things [ids] names. */
    data class Refused(
        val ids: Set<String>,
        val texts: Set<String>,
    ) : PageOutcome

    /** The page holds no more of these. */
    data object Full : PageOutcome

    /** Too many checks for one day. */
    data object Limited : PageOutcome

    data object Failed : PageOutcome

    /** The day someone under 18 may publish from. */
    data class TooYoung(
        val adultOn: LocalDate,
    ) : PageOutcome

    /** The one year that alone doesn't say whether they're 18. */
    data object NeedsMonth : PageOutcome

    data object NeedsUsername : PageOutcome

    data object PictureRefused : PageOutcome

    /** Not a picture the server can open. */
    data object PictureUnreadable : PageOutcome

    /** The address isn't at the company's own domain. */
    data object NotWorkEmail : PageOutcome

    data object TooManyCodes : PageOutcome

    data object CodeWrong : PageOutcome

    data object CodeExpired : PageOutcome
}

internal fun MutationResult<*>.pageOutcome(): PageOutcome =
    when (this) {
        is MutationResult.Done -> PageOutcome.Saved
        is MutationResult.Failed -> pageOutcome()
        MutationResult.Obsolete -> PageOutcome.Failed
    }

internal fun MutationResult.Failed.pageOutcome(): PageOutcome =
    when (code) {
        "WORDS_REFUSED" -> PageOutcome.Refused(details.strings("ids"), details.strings("texts"))
        "PAGE_FULL" -> PageOutcome.Full
        "TOO_YOUNG" -> details.adultOn()?.let(PageOutcome::TooYoung) ?: PageOutcome.Failed
        "BIRTH_MONTH_REQUIRED" -> PageOutcome.NeedsMonth
        "USERNAME_REQUIRED" -> PageOutcome.NeedsUsername
        "PICTURE_REFUSED" -> PageOutcome.PictureRefused
        "PICTURE_UNREADABLE" -> PageOutcome.PictureUnreadable
        "NOT_A_WORK_EMAIL" -> PageOutcome.NotWorkEmail
        "TOO_MANY_CODES" -> PageOutcome.TooManyCodes
        "CODE_WRONG" -> PageOutcome.CodeWrong
        "CODE_EXPIRED" -> PageOutcome.CodeExpired
        else -> if (status in REFUSED_USAGE) PageOutcome.Limited else PageOutcome.Failed
    }

/** Every change a page can hold is answered with the page as it is now. */
internal typealias PageWrite = MutationResult<OwnPageChange>

private val REFUSED_USAGE = setOf(402, 429)

private fun JsonElement?.strings(key: String): Set<String> =
    ((this as? JsonObject)?.get(key) as? JsonArray)?.mapNotNullTo(LinkedHashSet()) { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()

private fun JsonElement?.adultOn(): LocalDate? =
    ((this as? JsonObject)?.get("adultOn") as? JsonPrimitive)?.contentOrNull?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
