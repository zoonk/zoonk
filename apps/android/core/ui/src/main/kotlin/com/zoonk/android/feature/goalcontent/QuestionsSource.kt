package com.zoonk.android.feature.goalcontent

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import com.zoonk.android.R
import java.net.URI

/** Annotates [parts] found in [text] in order: links open their site, styles mark their words. */
fun annotate(
    text: String,
    vararg parts: Pair<String, Any>,
): AnnotatedString =
    buildAnnotatedString {
        var from = 0
        val found =
            parts
                .mapNotNull { (words, how) -> text.indexOf(words).takeIf { it >= 0 && words.isNotEmpty() }?.let { Triple(it, words, how) } }
                .sortedBy { it.first }
        for ((start, words, how) in found) {
            if (start < from) continue
            append(text.substring(from, start))
            when (how) {
                is LinkTarget -> {
                    withLink(LinkAnnotation.Url(how.url)) {
                        append(words)
                    }
                }

                is SpanStyle -> {
                    withStyle(how) { append(words) }
                }
            }
            from = start + words.length
        }
        append(text.substring(from))
    }

data class LinkTarget(
    val url: String,
)

/** A source's site as people say it: "inep.gov.br". */
fun sourceHost(url: String): String =
    runCatching { URI(url).host }
        .getOrNull()
        ?.removePrefix("www.")
        ?: url

/** Main's `QuestionsSourceText`: where an exam's questions per subject were counted, its site a link. */
@Composable
fun questionsSource(
    edition: String?,
    url: String,
): AnnotatedString {
    val publisher = sourceHost(url)
    val sentence =
        if (edition != null) {
            stringResource(R.string.goalcontent_questions_source_edition, edition, publisher)
        } else {
            stringResource(R.string.goalcontent_questions_source_latest, publisher)
        }

    return annotate(sentence, publisher to LinkTarget(url))
}
