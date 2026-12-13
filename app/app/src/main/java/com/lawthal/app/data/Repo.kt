package com.lawthal.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.lawthal.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Where pieces come from. The app ships with a snapshot of the published feed (assets/feed.json), so it
 * works offline from the first launch. When a feed address is configured it fetches newer pieces from
 * Lawthal's own site and keeps them, with their images, on the device. No account, no identifiers, no tracking.
 */
object Repo {
    private lateinit var app: Context
    var feed by mutableStateOf<Feed?>(null); private set
    var refreshing by mutableStateOf(false); private set
    var lastError by mutableStateOf<String?>(null); private set

    private val cacheFile get() = File(app.filesDir, "feed.json")
    private val imgDir get() = File(app.filesDir, "img").apply { mkdirs() }

    fun init(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext
    }

    /** Loads the newest feed on the device: the cached download if it is newer than the bundled snapshot. */
    suspend fun load(): Feed = withContext(Dispatchers.IO) {
        feed?.let { return@withContext it }
        val bundled = app.assets.open("feed.json").bufferedReader().use { it.readText() }.let(Feed::parse)
        val cached = runCatching { if (cacheFile.exists()) Feed.parse(cacheFile.readText()) else null }.getOrNull()
        val best = if (cached != null && cached.generated > bundled.generated) cached else bundled
        withContext(Dispatchers.Main) { feed = best }
        best
    }

    val canRefresh get() = BuildConfig.FEED_URL.isNotBlank()

    /** Fetches the feed from the site. Returns the slugs that are new since the previous feed, or null if nothing was fetched. */
    suspend fun refresh(): List<String>? = withContext(Dispatchers.IO) {
        if (!canRefresh) return@withContext null
        withContext(Dispatchers.Main) { refreshing = true; lastError = null }
        try {
            val before = load()
            val text = get(BuildConfig.FEED_URL)?.toString(Charsets.UTF_8) ?: throw IllegalStateException("Could not reach Lawthal")
            val fresh = Feed.parse(text)
            if (fresh.articles.isEmpty()) throw IllegalStateException("The feed was empty")
            if (fresh.generated <= before.generated) return@withContext emptyList()
            val tmp = File(app.filesDir, "feed.json.tmp"); tmp.writeText(text); tmp.renameTo(cacheFile)
            withContext(Dispatchers.Main) { feed = fresh }
            // Keep the library readable offline: fetch the images of the newest pieces.
            fresh.articles.take(30).forEach { a -> a.image?.let { runCatching { imageFile(it.id, fresh.siteUrl) } } }
            val old = before.articles.map { it.slug }.toSet()
            fresh.articles.map { it.slug }.filter { it !in old }
        } catch (e: Exception) {
            withContext(Dispatchers.Main) { lastError = e.message }
            null
        } finally {
            withContext(Dispatchers.Main) { refreshing = false }
        }
    }

    private fun get(url: String): ByteArray? {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 12_000; c.readTimeout = 20_000
        c.setRequestProperty("User-Agent", "LawthalAndroid/${BuildConfig.VERSION_NAME}")
        return try { if (c.responseCode == 200) c.inputStream.use { it.readBytes() } else null } finally { c.disconnect() }
    }

    // ---------- Images ----------
    private val memory = object : LruCache<String, Bitmap>(48 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    private fun imageFile(id: String, siteUrl: String): File? {
        val f = File(imgDir, "$id.jpg")
        if (f.exists()) return f
        if (!canRefresh || siteUrl.isBlank() || siteUrl.contains("example.com")) return null
        val bytes = get("${siteUrl.trimEnd('/')}/media/$id.jpg") ?: return null
        val tmp = File(imgDir, "$id.tmp"); tmp.writeBytes(bytes); tmp.renameTo(f)
        return f
    }

    /** The image for a piece, scaled for the screen: bundled, then downloaded, then fetched if online. */
    suspend fun image(id: String, maxWidth: Int = 1080): Bitmap? = withContext(Dispatchers.IO) {
        val key = "$id@$maxWidth"
        memory.get(key)?.let { return@withContext it }
        val bytes: ByteArray? = runCatching { app.assets.open("img/$id.webp").use { it.readBytes() } }.getOrNull()
            ?: runCatching { imageFile(id, feed?.siteUrl.orEmpty())?.readBytes() }.getOrNull()
        bytes ?: return@withContext null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= maxWidth) sample *= 2
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
        bmp?.also { memory.put(key, it) }
    }

    fun cached(id: String, maxWidth: Int = 1080): Bitmap? = memory.get("$id@$maxWidth")

    /** Removes downloaded pieces and images (the bundled snapshot stays). */
    fun clearDownloads() {
        cacheFile.delete(); imgDir.deleteRecursively(); memory.evictAll()
    }
}
