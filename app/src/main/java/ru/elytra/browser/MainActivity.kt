package ru.elytra.browser

import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast

class MainActivity : Activity() {
    private lateinit var address: EditText
    private lateinit var tabsBar: LinearLayout
    private lateinit var pages: LinearLayout
    private val tabs = mutableListOf<Tab>()
    private var active = 0
    private val prefs by lazy { getSharedPreferences("elytra", Context.MODE_PRIVATE) }

    private data class Tab(val web: WebView, var title: String = "Новая вкладка", var url: String = "")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(10, 10, 17)
        window.navigationBarColor = Color.rgb(10, 10, 17)
        buildUi()
        addTab("https://www.google.com")
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(12, 12, 12, 8)
            setBackgroundColor(Color.rgb(10, 10, 17))
        }
        tabsBar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        root.addView(tabsBar, LinearLayout.LayoutParams(-1, dp(42)))

        val addressRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), 0, dp(6), 0)
            background = rounded(Color.rgb(27, 27, 40), 24)
        }
        address = EditText(this).apply {
            setSingleLine(true)
            textSize = 14f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.LTGRAY)
            hint = "Поиск или адрес сайта"
            setBackgroundColor(Color.TRANSPARENT)
            imeOptions = EditorInfo.IME_ACTION_GO
            setPadding(dp(6), 0, dp(4), 0)
            setOnEditorActionListener { _, action, _ ->
                if (action == EditorInfo.IME_ACTION_GO) {
                    navigate(text.toString())
                    true
                } else false
            }
        }
        addressRow.addView(address, LinearLayout.LayoutParams(0, dp(48), 1f))
        addressRow.addView(smallButton("Перейти") { navigate(address.text.toString()) })
        root.addView(addressRow, LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(8) })

        pages = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(pages, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(8) })

        val nav = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(0, dp(6), 0, 0)
        }
        nav.addView(smallButton("←") { current()?.web?.goBack() }, weight())
        nav.addView(smallButton("→") { current()?.web?.goForward() }, weight())
        nav.addView(smallButton("↻") { current()?.web?.reload() }, weight())
        nav.addView(smallButton("Закладки") { showSaved("bookmarks") }, weight())
        nav.addView(smallButton("История") { showSaved("history") }, weight())
        nav.addView(smallButton("+") { addTab("https://www.google.com") }, weight())
        root.addView(nav, LinearLayout.LayoutParams(-1, dp(48)))
        setContentView(root)
    }

    private fun addTab(url: String) {
        val web = WebView(this)
        web.setBackgroundColor(Color.rgb(15, 15, 23))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.loadsImagesAutomatically = true
        web.settings.setSupportZoom(true)
        web.settings.builtInZoomControls = true
        web.settings.displayZoomControls = false
        web.settings.javaScriptCanOpenWindowsAutomatically = false
        CookieManager.getInstance().setAcceptCookie(true)

        web.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView?, title: String?) {
                val index = tabs.indexOfFirst { it.web === web }
                if (index >= 0) {
                    tabs[index].title = title ?: "ELYTRA"
                    refreshTabs()
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = false
            override fun onPageFinished(view: WebView?, url: String?) {
                val index = tabs.indexOfFirst { it.web === web }
                if (index >= 0) {
                    tabs[index].url = url ?: ""
                    if (index == active) address.setText(url ?: "")
                    saveHistory(url ?: "")
                }
            }
        }
        web.setDownloadListener(DownloadListener { downloadUrl, userAgent, contentDisposition, mimeType, _ ->
            try {
                val filename = android.webkit.URLUtil.guessFileName(downloadUrl, contentDisposition, mimeType)
                val request = DownloadManager.Request(Uri.parse(downloadUrl))
                    .setMimeType(mimeType)
                    .addRequestHeader("User-Agent", userAgent)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setTitle(filename)
                    .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS, filename)
                (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                Toast.makeText(this, "Загрузка началась", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) {
                Toast.makeText(this, "Не удалось начать загрузку", Toast.LENGTH_SHORT).show()
            }
        })

        tabs.add(Tab(web))
        active = tabs.lastIndex
        pages.addView(web, LinearLayout.LayoutParams(-1, -1))
        refreshTabs()
        web.loadUrl(url)
    }

    private fun navigate(raw: String) {
        val value = raw.trim()
        if (value.isEmpty()) return
        val target = when {
            value.startsWith("http://") || value.startsWith("https://") -> value
            value.contains(".") && !value.contains(" ") -> "https://$value"
            else -> "https://www.google.com/search?q=" + Uri.encode(value)
        }
        current()?.web?.loadUrl(target)
    }

    private fun current(): Tab? = tabs.getOrNull(active)

    private fun refreshTabs() {
        tabsBar.removeAllViews()
        tabs.forEachIndexed { index, tab ->
            val button = Button(this).apply {
                text = "${index + 1} · ${tab.title.take(9)}"
                textSize = 10f
                isAllCaps = false
                setTextColor(Color.WHITE)
                setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                    if (index == active) Color.rgb(83, 91, 220) else Color.rgb(34, 34, 48)
                ))
                setOnClickListener { switchTab(index) }
                setOnLongClickListener { closeTab(index); true }
            }
            tabsBar.addView(button, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(4) })
        }
    }

    private fun switchTab(index: Int) {
        if (index !in tabs.indices) return
        tabs.forEach { it.web.visibility = View.GONE }
        active = index
        tabs[index].web.visibility = View.VISIBLE
        address.setText(tabs[index].url)
        refreshTabs()
    }

    private fun closeTab(index: Int) {
        if (tabs.size == 1) {
            tabs[0].web.loadUrl("about:blank")
            return
        }
        pages.removeView(tabs[index].web)
        tabs[index].web.destroy()
        tabs.removeAt(index)
        active = (index - 1).coerceAtLeast(0)
        switchTab(active)
    }

    private fun saveHistory(url: String) {
        if (url.isBlank() || url == "about:blank") return
        val old = prefs.getString("history", "") ?: ""
        val updated = (listOf(url) + old.lines().filter { it.isNotBlank() && it != url }.take(99))
            .joinToString("\n")
        prefs.edit().putString("history", updated).apply()
    }

    private fun showSaved(key: String) {
        val title = if (key == "bookmarks") "Закладки" else "История"
        val values = (prefs.getString(key, "") ?: "").lines().filter { it.isNotBlank() }
        val message = if (values.isEmpty()) "$title пока пусты" else values.take(12).joinToString("\n")
        android.app.AlertDialog.Builder(this).setTitle(title).setMessage(message)
            .setPositiveButton("Добавить текущую в закладки") { _, _ ->
                val url = current()?.url.orEmpty()
                if (url.isNotBlank()) {
                    val old = prefs.getString("bookmarks", "") ?: ""
                    val updated = (listOf(url) + old.lines().filter { it.isNotBlank() && it != url })
                        .joinToString("\n")
                    prefs.edit().putString("bookmarks", updated).apply()
                    Toast.makeText(this, "Добавлено", Toast.LENGTH_SHORT).show()
                }
            }.setNegativeButton("Закрыть", null).show()
    }

    private fun smallButton(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        textSize = 10f
        isAllCaps = false
        setTextColor(Color.WHITE)
        setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(35, 35, 52)))
        setOnClickListener { action() }
    }

    private fun rounded(color: Int, radius: Int) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(radius).toFloat()
    }

    private fun weight() = LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(3) }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    @Deprecated("Deprecated in Android")
    override fun onBackPressed() {
        val web = current()?.web
        if (web?.canGoBack() == true) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        tabs.forEach { it.web.destroy() }
        tabs.clear()
        super.onDestroy()
    }
}
