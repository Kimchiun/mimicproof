# When a test fails

MimicProof tells you what went wrong and what was on the screen. **It does not tell you yet whether the app or the test is at fault.** This page helps you decide. If you are still not sure at the end, send the result to a developer.

**Copy the screenshot before you run the test again.** The next run can replace it.

## 1. Was the app checked at all?

Look at the last line. If it says `not run` or `could not be checked`, the test never got an answer about the app. Fix this first:

| What you see | What to do |
|---|---|
| `File not found: ...` or `Could not find mimicproof.config.yaml` | Are you in the right folder? Type `dir` to see what is in it. If the message also names a file that ends in `.txt`, [rename that file](../../README.md#test-your-own-site) |
| `A test file must be written as "name: value"` or `apps needs at least one app` | Did you save the file it names? Until you save it in your editor, the file is still empty |
| `The environment variable ... is not set` | [Set the password again](#the-password-may-be-wrong). Each new terminal window starts without it |
| `Cannot connect to ...` | Open the same address in your own browser. Is the site running? Is the address in `mimicproof.config.yaml` right? |
| `The indentation or punctuation is off` | Compare the line it names with the line above it. Text with a `:`, `#` or comma needs quotes: `visible: "Total: $4.50"` |

## 2. Read the failure

Find the line that starts with `FAIL`, read the lines under it, then open the screenshot. Its path is printed below them.

```text
  FAIL  Tap Banana (10039ms)

    Tap text="Banana": the element is not on the screen. Looking for: text="Banana"
      Buttons and links on the screen: "Apple $3.00", "Grapes $8.00"
      Text that appeared after the last tap: "Products", "Apple", "$3.00", "Grapes", "$8.00"
      Waited 10.0s (the element is not on the screen 10.0s)
    This step is in examples\flows\order.yaml:7

  Screenshot: .mimicproof\A-customer-can-order-a-banana-web.png
```

Here the test wanted to tap "Banana". The product page did open, but it only had "Apple" and "Grapes", even after 10 seconds.

**The step may be in another file than your test.** `This step is in login.yaml:3` means line 3 of `login.yaml`, the file with the steps for logging in.

**Look at the times after `Waited`.** They show what the test was waiting for, in order:

```text
      Waited 10.0s (the element is not on the screen 7.4s, the element keeps moving 0.0s, another element is in the way 2.6s)
```

This page was still loading when the time ran out. It may be slow, not broken. If the whole 10 seconds went to one thing, the page is more likely to be stuck, or the element was never there. To find out, give it more time: add `--timeout 30000` to the command. If the test passes then, tell the developers that the page is slow. If slow is normal on your test server, [raise the limit](your-own-site.md#more-than-one-test).

## 3. Ask one question

Find the line you got, and answer the question next to it.

| What you see | Ask yourself |
|---|---|
| `The screen is blank: there is no text, picture or button on it` | Is there also a line that starts with `LOG   [app]`? Then the app reported an error. If not, open the same page by hand. Is it blank there too? |
| `There are no buttons or links on the screen` | Does the test server have data for this page? If you cannot see that yourself, ask whoever looks after the test server or its data |
| `Buttons and links on the screen: ...`, without the one you want | Is it there under another name, such as "Sign in" instead of "Log in"? If not, should it still be on this page today? |
| `the element is disabled` | What does the screenshot show near it? "Sold out" there means it is meant to be off. Is there a field to fill in first? |
| `Similar elements: button name="Pay later"` | Does it still do the same thing, and only its name changed? |
| `Text that appeared after the last tap: "Wrong email or password"` | Can you log in by hand with the same account? [The password may be wrong](#the-password-may-be-wrong) |
| `Expected text "$4.50", got "$45.00"` | Which of the two is right today? |
| `Expected checked true, got false` | Did an earlier run stop halfway and leave this setting on? Then this run turned it off instead of on. [Make sure it is off](your-own-site.md#did-it-really-save) and run the test again. If it still fails, turn the setting on by hand. Is it still on when you open the page again? |
| `The element is gone, but text="Banana" is no longer on the screen either` | Should "Banana" have stayed? Then the app removed too much. Report it |
| `another element is in the way`, with `In the way: "Loading"` | Slow or stuck? Look at the times after `Waited`, as above. If it is stuck, send it to a developer |
| `another element is in the way`, with a newsletter or cookie window | Does it appear every time? Then [add a step that closes it](your-own-site.md#windows-that-only-appear-sometimes) |
| `No text on the screen has changed since` | Do the same tap by hand. Does anything happen? If the last tap was on a checkbox, skip this line: a checkbox does not change any text |
| `LOG   [app] Uncaught exception: ...` | Nothing to ask. The app itself reported an error. Send that line to a developer |

Then decide:

- **The app changed on purpose:** update the test.
- **The app should not do this:** report it, even if you do not know why it happens.
- **The data, the server or your own settings are wrong:** neither the app nor the test needs a change. Put it right, or ask whoever looks after the test server, then run the test again.
- **You cannot tell:** do the same steps by hand in a browser. If that does not settle it, send the result to a developer.

It helps to know whether this test has passed before. If it has, and nobody edited it, something else changed: the app, the data or the server. If it has never passed, check the test first.

### The password may be wrong

The output hides it, so you cannot see a typing mistake there. First log in by hand, with the same email and password. If that fails too, the password has changed or the account is locked. If it works, set the password again in the terminal where you run the tests:

```powershell
# Windows PowerShell
$env:MY_SITE_PASSWORD = 'your test password'
```

```sh
# macOS, Linux
export MY_SITE_PASSWORD='your test password'
```

Use the name that stands after `env:` in `login.yaml`, and **keep the single quotes**. With double quotes, a `$` in the password would be changed. If the password itself has a single quote in it, type that one twice in PowerShell.

## 4. It is on the screen, but the test cannot find it

This is usually about the test, not the app:

| What you see | What to do |
|---|---|
| `... only as part of a longer text: "Welcome to Acme"` | Write the whole text. If this test used to pass, see [below](#only-the-look-of-the-app-changed) |
| `... but with different capital letters: "welcome to acme"` | Write it the way the screen shows it |
| `more than one element matches` | Compare the lines under it. If the one you want has its own ID or name, [use that](your-own-site.md#several-buttons-with-the-same-name). If they are all the same, ask a developer to add one. There is no other way yet. If one of them is left over from an earlier run, [clean it up](your-own-site.md#did-it-really-save) |
| `Expected 2 elements, got 0`, with `Elements with that name but another role: link 2` | They are links, not buttons. [Write `role: link`](your-own-site.md#how-to-say-which-element-you-mean) |
| `Similar elements:` shows a button with exactly your word, or `"More" is the name of a button, not text shown on the screen` | The button is a picture, and the word is only its name. Write `tap: { role: button, name: More }`, or the same after `visible:` |
| You looked for an `id`, and the text is still there | The ID may have changed. Ask a developer, or look for the text instead |
| `Some areas cannot be read: iframe` | The page has a part that comes from somewhere else, such as a card form. MimicProof [cannot read it yet](../../README.md#what-works-today-and-what-does-not) |

### Only the look of the app changed

Sometimes the app is fine, but its words look a little different, and you have to update the test:

| What changed | Does the test need a change? |
|---|---|
| "Saved" became "Saved!" | Yes |
| "Orders" became "Orders (3)" | Usually |
| "Pay" became "PAY" on the screen, even if only the style changed | Yes |
| "Pay" became "🔒 Pay" | Usually, if you check it with `visible` or write `role` and `name`. If the step is `tap: Pay`, only when the lock was typed into the name of the button |
| A button got a picture that is not an emoji | Not if the step is `tap: Pay`. With `visible`, or with `role` and `name`, a few kinds of pictures count as part of the text |

**Copy the words from the failure message.** It shows the text as MimicProof reads it. If you see a small box there, or a word that is not on the screen, such as `lock Pay`, that is the picture. Use the [ID](your-own-site.md#how-to-say-which-element-you-mean) instead.

MimicProof is strict here on purpose. If `visible: Paid` also accepted "Not paid" or "❌ Paid", the test would pass on a wrong screen.

## 5. Send it to a developer

There is no report file yet, so send these three:

1. Everything the terminal printed for this test
2. The screenshot, from the `.mimicproof` folder next to `mimicproof.config.yaml`
3. The test file

Passwords you set with `env` are hidden in the output and in the screenshot. Anything else on the page is not, such as a customer's name or address. Look at the picture before you send it.

**The next run can replace the screenshot**, so send the copy you made at the start. Tests with the same `name` also share one picture. Give every test its own name.

## A pass can have notes too

`PASS` covers what the test checks, and nothing else. Read the lines that start with `NOTE`. This one matters most:

```text
  NOTE  Everything checked after "Tap Help" was already true before it, so this run cannot tell whether it worked. Check something that it changes
```

The test passed, but it would also have passed if the button did nothing. Add an `expect` for something that only appears after the tap.

Another one is about text that did not stay:

```text
  NOTE  text="Welcome back" was on the screen when it was checked, but it went away while watching for the next check. A message may do that by itself, but it may also have been removed together with something else. If it should stay, check it once more after that
```

If it is a message that goes away by itself, you can ignore this note. If it should have stayed, add the same `expect` once more after the `notVisible`.
