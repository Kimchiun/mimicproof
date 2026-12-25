package dev.mimicproof.shop

import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.animation.DecelerateInterpolator
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Locale

/** The screens of examples/SHOP.md made with Android Views. It has no code for the test tool. */
class MainActivity : Activity() {
    private class Product(val id: String, val name: String, val price: Double)

    private val products = listOf(Product("apple", "Apple", 3.0), Product("banana", "Banana", 4.5), Product("grape", "Grapes", 8.0))
    private val newTexts = mapOf("Log in" to "Sign in", "Order" to "Order now", "Pay" to "Pay now", "Recipient" to "Recipient name", "Address" to "Delivery address")

    private lateinit var root: FrameLayout
    private var delay = 0L
    private var anim = 0L
    private var bug = ""
    private var change = emptySet<String>()

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        delay = intent.getStringExtra("delay")?.toLong() ?: 0
        anim = intent.getStringExtra("anim")?.toLong() ?: 0
        bug = intent.getStringExtra("bug").orEmpty()
        change = intent.getStringExtra("change").orEmpty().split(',').toSet()
        root = FrameLayout(this).apply { fitsSystemWindows = true }
        setContentView(root)
        login()
        // The window is up, but the app answers nothing for this long.
        intent.getStringExtra("busy")?.let { root.post { SystemClock.sleep(it.toLong()) } }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun idOf(name: String) = resources.getIdentifier(if ("ids" in change && name != "veil") "x_$name" else name, "id", packageName)
    private fun textOf(s: String) = if ("texts" in change) newTexts[s] ?: s else s
    private fun usd(n: Double) = "$" + String.format(Locale.US, "%.2f", n)
    private fun value(id: String) = findViewById<EditText>(idOf(id)).text.toString()

    private fun label(id: String?, s: String) = TextView(this).apply { if (id != null) this.id = idOf(id); text = s; textSize = 16f }
    private fun title(id: String?, s: String) = label(id, s).apply { textSize = 24f; if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }
    private fun button(id: String?, s: String, onClick: () -> Unit) = Button(this).apply {
        if (id != null) this.id = idOf(id)
        text = textOf(s)
        isAllCaps = false
        setOnClickListener { onClick() }
    }
    private fun field(id: String, name: String, type: Int = InputType.TYPE_CLASS_TEXT): Array<View> {
        val input = EditText(this).apply { this.id = idOf(id); inputType = type; isSingleLine = true }
        // isSingleLine changes how passwords are shown, so set inputType again at the end.
        input.inputType = type
        return arrayOf(label(null, textOf(name)).apply { labelFor = input.id }, input)
    }

    private fun veil() = FrameLayout(this).apply {
        id = idOf("veil")
        isClickable = true
        setBackgroundColor(Color.argb(102, 0, 0, 0))
        addView(TextView(context).apply { text = "Loading"; setTextColor(Color.WHITE) }, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
    }

    private fun show(first: Boolean = false, stuck: Boolean = false, build: () -> List<View>) {
        root.removeAllViews()
        val fill = {
            val flip = "layout" in change
            val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; val p = dp(if (flip) 8 else 24); setPadding(p, p, p, p) }
            build().let { if (flip) it.asReversed() else it }.forEach {
                column.addView(it, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = dp(10) })
            }
            val page = ScrollView(this).apply { addView(column) }
            root.addView(page, 0, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            if (anim > 0) {
                page.translationX = resources.displayMetrics.widthPixels.toFloat()
                page.animate().translationX(0f).setDuration(anim).setInterpolator(DecelerateInterpolator())
            }
        }
        if (delay == 0L || first) {
            fill()
            if (stuck) root.addView(veil())
            return
        }
        // The frame shows right away and the content comes late. The loading cover stays for a moment after the content is there.
        val cover = veil()
        root.addView(cover)
        root.postDelayed({
            fill()
            if (!stuck) root.postDelayed({ root.removeView(cover) }, delay / 2)
        }, delay / 2)
    }

    private fun login() = show(first = true) {
        val error = label("login_error", "Wrong email or password").apply { visibility = View.GONE }
        val submit = {
            if (bug != "login-noop") {
                if (bug != "login-reject" && value("email") == "test@example.com" && value("password") == "shop-pass-1") list()
                else error.visibility = View.VISIBLE
            }
        }
        listOf(
            title(null, "Example Shop"),
            *field("email", "Email", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS),
            *field("password", "Password", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD),
            button("login", "Log in", submit),
            error,
        )
    }

    private fun list(): Unit = show {
        val items = if (bug == "list-empty") emptyList() else products.filterNot { bug == "list-missing" && it.id == "banana" }
        listOf(title(null, "Products")) + items.map { p -> button("product_${p.id}", p.name) { detail(p) } }
    }

    private fun detail(p: Product) = show {
        listOf(
            title("product_name", p.name),
            label("price", usd(if (bug == "price-wrong") p.price * 10 else p.price)),
            button("order", "Order") { order(p) }.apply { isEnabled = bug != "order-disabled" },
        )
    }

    private fun order(p: Product) = show(stuck = bug == "veil-stuck") {
        val action = when (bug) {
            "pay-missing" -> button("cancel", "Cancel") { list() }
            "pay-later" -> button(null, "Pay later") { list() }
            else -> button("pay", "Pay") {
                check(bug != "crash") { "Payment module not found" }
                if (value("recipient").isNotEmpty() && value("address").isNotEmpty()) done(p)
            }
        }
        listOf(
            title(null, "Order form"), *field("recipient", "Recipient"), *field("address", "Address"),
            CheckBox(this).apply { id = idOf("leave_at_door"); text = "Leave at the door" },
            label("total", "Total ${usd(p.price)}"), action,
        )
    }

    private fun done(p: Product) = show { listOf(title("done", "Your order is complete"), label(null, p.name)) }
}
