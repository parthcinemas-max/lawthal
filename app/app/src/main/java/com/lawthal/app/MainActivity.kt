package com.lawthal.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.mutableStateOf
import com.lawthal.app.ui.LawthalRoot

class MainActivity : ComponentActivity() {
    /** A piece to open, from the widget or a notification. */
    private val openSlug = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        openSlug.value = intent?.getStringExtra(EXTRA_SLUG)
        setContent { LawthalRoot(openSlug.value) { openSlug.value = null } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra(EXTRA_SLUG)?.let { openSlug.value = it }
    }

    override fun onDestroy() {
        if (isFinishing) Speech.shutdown()
        super.onDestroy()
    }

    companion object { const val EXTRA_SLUG = "slug" }
}
