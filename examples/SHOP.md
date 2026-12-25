# The example shop

The same screens exist on the web and on Android. Each situation below can be switched on when the app opens: with a query string on the web, with an intent extra on Android.

Log in with `test@example.com` / `shop-pass-1`. These values only exist inside the example.

## Screens

| Screen | Element IDs |
|---|---|
| Log in | `email`, `password`, `login`, `login_error` |
| Products | `product_apple`, `product_banana`, `product_grape`. On the web also `product_orange`, `product_lemon`, `product_avocado` |
| Product details | `product_name`, `price`, `order` |
| Order form, on the web "Checkout" | `recipient`, `address`, `leave_at_door`, `total`, `pay` |
| Complete | `done` |

## Switches

| Name | Value | Meaning |
|---|---|---|
| `delay` | milliseconds | The next screen's content arrives late. A loading veil covers it meanwhile |
| `anim` | milliseconds | Screens slide in from the right |
| `change` | `ids`, `texts`, `layout` (separate several with commas) | The app works the same; only its IDs, wording or layout change |
| `bug` | see below | Puts in one real bug |

| `bug` | Symptom |
|---|---|
| `login-noop` | The log in button does nothing |
| `login-reject` | The right password is refused |
| `list-empty` | The product list is empty |
| `list-missing` | Banana is missing from the list |
| `price-wrong` | The details screen shows the wrong price |
| `order-disabled` | The order button is disabled |
| `pay-missing` | The pay button became a cancel button |
| `pay-later` | The pay button became "Pay later" and no order is placed |
| `veil-stuck` | The loading veil over the order form never goes away |
| `crash` | Paying crashes the app. On the web it throws and the page goes blank |

To see one, open the app with the switch in a test: `- open: { reset: true, params: { bug: price-wrong } }`
