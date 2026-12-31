package com.zoonk.android.feature.collection

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.ChallengeWin
import com.zoonk.api.models.CollectionGlasses
import com.zoonk.api.models.CollectionOpens
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CollectionUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aPairThisBuildCannotDrawHasNoTile() {
        assertEquals(emptyList<Any>(), listOf(unknownValue<CollectionGlasses>("CollectionGlasses.glasses")).known())
    }

    @Test
    fun aPairThatOpensSomewhereNewOpensNothing() {
        val pair =
            CollectionGlasses(
                glasses = CollectionGlasses.Glasses.STAR,
                owned = false,
                opens = unknownValue<CollectionOpens>("CollectionOpens"),
            )
        assertNull(pair.door)
    }

    @Test
    fun aWinOfAKindThisBuildDoesNotKnowIsJustTheTrickster() {
        val win = unknownValue<ChallengeWin>("ChallengeWin.kind")
        var name: String? = null

        compose.setContent { name = winKindName(win.kind) }
        compose.waitForIdle()

        assertEquals(appString(R.string.collection_kind_trickster), name)
    }
}
