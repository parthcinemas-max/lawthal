package com.lawthal.app.data

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * Everything the reader chooses, kept only on this device (SharedPreferences, excluded from backup):
 * saved pieces, pieces read, sections followed, alerts, theme, text size and listening speed.
 */
object Prefs {
    private lateinit var sp: SharedPreferences

    var saved by mutableStateOf(listOf<String>()); private set
    var read by mutableStateOf(setOf<String>()); private set
    var followed by mutableStateOf(setOf<String>()); private set
    var alerts by mutableStateOf(false); private set
    var theme by mutableStateOf("system"); private set        // system | light | dark
    var textScale by mutableStateOf(1f); private set          // 0.85 .. 1.4
    var speechRate by mutableStateOf(1f); private set         // 0.75 .. 1.5
    var seenHints by mutableStateOf(false); private set

    fun init(context: Context) {
        if (::sp.isInitialized) return
        sp = context.applicationContext.getSharedPreferences("lawthal", Context.MODE_PRIVATE)
        saved = sp.getString("saved", "")!!.split('|').filter { it.isNotBlank() }
        read = sp.getStringSet("read", emptySet())!!.toSet()
        followed = sp.getStringSet("followed", emptySet())!!.toSet()
        alerts = sp.getBoolean("alerts", false)
        theme = sp.getString("theme", "system")!!
        textScale = sp.getFloat("textScale", 1f)
        speechRate = sp.getFloat("speechRate", 1f)
        seenHints = sp.getBoolean("seenHints", false)
    }

    fun isSaved(slug: String) = slug in saved
    fun toggleSave(slug: String) {
        saved = if (slug in saved) saved - slug else listOf(slug) + saved
        sp.edit().putString("saved", saved.joinToString("|")).apply()
    }
    fun markRead(slug: String) {
        if (slug in read) return
        read = read + slug; sp.edit().putStringSet("read", read).apply()
    }
    fun toggleFollow(id: String) {
        followed = if (id in followed) followed - id else followed + id
        sp.edit().putStringSet("followed", followed).apply()
    }
    fun updateAlerts(on: Boolean) { alerts = on; sp.edit().putBoolean("alerts", on).apply() }
    fun updateTheme(t: String) { theme = t; sp.edit().putString("theme", t).apply() }
    fun updateTextScale(s: Float) { textScale = s; sp.edit().putFloat("textScale", s).apply() }
    fun updateSpeechRate(r: Float) { speechRate = r; sp.edit().putFloat("speechRate", r).apply() }
    fun hintsSeen() { seenHints = true; sp.edit().putBoolean("seenHints", true).apply() }

    /** Erases everything the reader has chosen on this device. */
    fun clearAll() {
        sp.edit().clear().apply()
        saved = emptyList(); read = emptySet(); followed = emptySet(); alerts = false
        theme = "system"; textScale = 1f; speechRate = 1f; seenHints = false
    }
}
