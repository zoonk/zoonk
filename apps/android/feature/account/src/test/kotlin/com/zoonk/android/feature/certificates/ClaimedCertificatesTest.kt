package com.zoonk.android.feature.certificates

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.account
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.CertificateImageUrls
import com.zoonk.api.models.OwnedCertificate
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.net.URI
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w390dp-h850dp-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ClaimedCertificatesTest {
    @get:Rule
    val rule = createComposeRule()

    private val api = HeldCertificates(unseenCertificate())

    @Test
    fun aClaimedCertificateIsAcknowledgedOnlyOnceItShows() {
        val app = AppContainer.preview(RuntimeEnvironment.getApplication(), account = account(ANA), certificatesApi = api)
        val route = AppRoute.ClaimedCertificates(listOf(CODE))
        rule.setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                LaunchedEffect(navigator) { navigator.open(route) }
                ClaimedCertificatesScreen(route, app, navigator)
            }
        }
        app.scope.launch { app.sessions.restore() }
        rule.waitUntil { app.sessions.current != null }
        rule.waitForIdle()
        assertEquals(emptyList<String>(), api.acknowledged)

        rule.runOnIdle { app.certificates.certificates.replace(listOf(api.certificate)) }
        rule.onNodeWithText(appString(R.string.certificates_gate_title)).assertIsDisplayed()
        assertEquals(listOf(CODE), api.acknowledged)
        System.getProperty("zoonk.shots").orEmpty().takeIf { it.isNotEmpty() }?.let { folder ->
            val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
            writeRender(File(folder, "claimed-certificate-phone.png").apply { parentFile?.mkdirs() }, bitmap)
        }
    }
}

/** The learner's certificates, whose read never answers. */
private class HeldCertificates(
    val certificate: OwnedCertificate,
) : CertificatesApi {
    val acknowledged = mutableListOf<String>()

    override suspend fun list(session: AuthenticatedSession): List<OwnedCertificate> = awaitCancellation()

    override suspend fun markShown(
        session: AuthenticatedSession,
        code: String,
    ) {
        acknowledged += code
    }

    override suspend fun claim(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = listOf(certificate)
}

private fun unseenCertificate(): OwnedCertificate {
    val picture = "https://www.zoonk.com/en/c/$CODE/image"
    return OwnedCertificate(
        canDo = emptyList(),
        category = null,
        code = CODE,
        completedOn = LocalDate(2026, 11, 3),
        courseId = null,
        courseLevel = null,
        kind = OwnedCertificate.Kind.COURSE,
        language = "en",
        lessonsStudied = 12,
        lessonsTestedOut = 0,
        level = null,
        minutes = 240,
        recipientName = "Ana Souza",
        targetLanguage = null,
        title = "ENEM",
        topics = emptyList(),
        locked = true,
        shownAt = null,
        imageUrls =
            CertificateImageUrls(
                link = URI("$picture/link.png"),
                post = URI("$picture/post.png"),
                print = URI("$picture/print.png"),
                screen = URI("$picture/screen.png"),
            ),
        linkedInUrl = URI("https://www.linkedin.com/profile/add"),
        url = URI("https://www.zoonk.com/c/$CODE"),
    )
}

private const val CODE = "K7QF2M9XHD4P"
