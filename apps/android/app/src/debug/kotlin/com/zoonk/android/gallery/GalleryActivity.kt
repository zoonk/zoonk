package com.zoonk.android.gallery

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import com.zoonk.android.app.ContainerApplication
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.ui.theme.ZoonkTheme

class GalleryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // The maps draw from the app's own base-map store, as a lesson's do.
        val maps = (application as ContainerApplication).container.baseMaps
        setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalBaseMaps provides maps) { ComponentGallery() }
            }
        }
    }
}
