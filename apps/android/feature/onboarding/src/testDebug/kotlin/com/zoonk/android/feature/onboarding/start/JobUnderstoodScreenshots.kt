package com.zoonk.android.feature.onboarding.start

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.brands.CompanyPlanViewModel
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.NamedOpening
import com.zoonk.api.models.NamedOpeningCompany
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of a job named in the goal box: `--tests '*JobUnderstoodScreenshots*' --rerun -Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class JobUnderstoodScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("job-understood-phone")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi", fontScale = 2f)
    fun darkLargeText() = capture("job-understood-dark-font200")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("job-understood-tablet")

    private fun capture(name: String) {
        compose.setContent {
            val plan = remember { CompanyPlanViewModel(SavedStateHandle()) { WriteOutcome.Failed } }
            ZoonkTheme {
                PageScaffold(onBack = {}) { padding ->
                    Box(Modifier.padding(padding)) { SetupColumn { JobUnderstood(NAMED, plan, {}, {}) } }
                }
            }
        }
        compose.waitForIdle()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private companion object {
        val NAMED =
            NamedOpening(
                NamedOpeningCompany("#0f766e", "haldenbikes.example", null, "Halden Bikes", "halden-bikes"),
                BrandOpening(
                    id = UUID.fromString("00000000-0000-4000-8000-0000000000c1"),
                    place = "Copperhill, Colorado",
                    slug = "workshop-mechanic",
                    team = "Workshop",
                    title = "Workshop Mechanic",
                    applyUrl = "https://haldenbikes.example/jobs/1",
                    asks = listOf("Check chains and say if the cassette is worn", "Fit chains and set gears"),
                    isOpen = true,
                    isPaidByCompany = true,
                ),
            )
    }
}
