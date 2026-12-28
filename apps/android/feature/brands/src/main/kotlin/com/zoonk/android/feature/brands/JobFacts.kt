package com.zoonk.android.feature.brands

import android.icu.text.NumberFormat
import android.icu.util.Currency
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formattingLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningPay
import java.util.Locale

/** The quiet row under a job's title. What the posting doesn't say isn't there. */
@Composable
internal fun JobFacts(job: BrandOpening) {
    val locale = currentLocale()
    val written = job.writtenIn
    listOfNotNull(
        job.places
            .map { it.place }
            .factsLine()
            .ifEmpty { null },
        job.workMode?.label(),
        job.employment?.label(),
        job.pay?.let { payText(it, formattingLocale(locale.language)) },
    ).forEach { Text(it, Modifier.padding(vertical = FACT_ROOM)) }

    if (written != null && job.language != null && job.language != written) {
        LinkFact(job.applyUrl, stringResource(R.string.brands_job_posted_in, languageName(written, locale)))
    }
}

@Composable
private fun BrandOpening.WorkMode.label(): String? =
    when (this) {
        BrandOpening.WorkMode.HYBRID -> R.string.brands_job_hybrid
        BrandOpening.WorkMode.ON_SITE -> R.string.brands_job_on_site
        BrandOpening.WorkMode.REMOTE -> R.string.brands_job_remote
        BrandOpening.WorkMode.UNKNOWN_DEFAULT_OPEN_API -> null
    }?.let { stringResource(it) }

@Composable
private fun BrandOpening.Employment.label(): String? =
    when (this) {
        BrandOpening.Employment.CONTRACT -> R.string.brands_job_contract
        BrandOpening.Employment.FULL_TIME -> R.string.brands_job_full_time
        BrandOpening.Employment.INTERNSHIP -> R.string.brands_job_internship
        BrandOpening.Employment.PART_TIME -> R.string.brands_job_part_time
        BrandOpening.Employment.TEMPORARY -> R.string.brands_job_temporary
        BrandOpening.Employment.UNKNOWN_DEFAULT_OPEN_API -> null
    }?.let { stringResource(it) }

/** The amounts as the reader's language writes them, or the company's own words without them or for a period this build doesn't know. */
@Composable
private fun payText(
    pay: BrandOpeningPay,
    locale: Locale,
): String? {
    val min = pay.min
    val max = pay.max
    val currency = pay.currency
    if (min == null || max == null || currency == null) return pay.words
    val amounts = formatAmounts(min, max, currency, locale)
    val period =
        when (pay.period) {
            BrandOpeningPay.Period.HOUR -> R.string.brands_job_pay_hour
            BrandOpeningPay.Period.MONTH -> R.string.brands_job_pay_month
            BrandOpeningPay.Period.YEAR -> R.string.brands_job_pay_year
            BrandOpeningPay.Period.UNKNOWN_DEFAULT_OPEN_API -> return pay.words
            null -> return amounts
        }
    return stringResource(period, amounts)
}

/**
 * "€58,000–72,000": one amount or from one to another, the currency once on the side this language writes it, and cents only
 * where one of them has some.
 */
internal fun formatAmounts(
    min: Double,
    max: Double,
    currency: String,
    locale: Locale,
): String {
    val digits = if (min % 1 == 0.0 && max % 1 == 0.0) 0 else 2
    val money = NumberFormat.getCurrencyInstance(locale).apply { this.currency = Currency.getInstance(currency) }
    val bare = NumberFormat.getNumberInstance(locale)
    listOf(money, bare).forEach {
        it.minimumFractionDigits = digits
        it.maximumFractionDigits = digits
    }
    val least = money.format(min)
    return when {
        min == max -> least
        least.first().isDigit() -> "${bare.format(min)}–${money.format(max)}"
        else -> "$least–${bare.format(max)}"
    }
}
