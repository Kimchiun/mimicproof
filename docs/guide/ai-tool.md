# Writing tests with an AI tool

You tell your AI tool what a customer does. It opens your app through MimicProof, does one step after the other, and saves the steps as a test. After that, **the test runs without any AI**, like every other test.

> **This is new.** So far, one test has been made with it in a real AI tool: Claude Code on Windows, with the example shop. It passed on the working shop, and it failed for 9 of the 10 bugs that the shop can show. The tenth was a wrong price, and the AI tool [had not been told the right one](#say-what-to-test). It has not been tried with another AI tool, or on macOS or Linux. Read each test before you rely on it.

## Before you start

What the AI tool sees may be sent to the company that makes it.

- **Make sure that the app only has test data.** What is written on a button, a link or a heading is its name, and the AI tool gets it even if you only allow names. That can be the name of a customer or an amount. MimicProof cannot tell that it is personal, so it does not hide it.
- **Do not allow an app that shows a password or a key on the screen.** MimicProof can only hide what it knows, such as the password that you set in the terminal. It does not know a new key that the app shows. And if the app has a search box, an AI tool could even find out a hidden password there, letter by letter: the row with the password only stays while the letters are right. This is also true if you only allow names.
- **If you do not know whether your company allows AI tools, ask first.**

You also need MimicProof in a folder of your own. Do steps 1 and 2 of [Test your own site](../../README.md#test-your-own-site) first.

## Connect it

**Claude Code:** type this in the folder with your `mimicproof.config.yaml`. It counts for this folder only.

```sh
claude mcp add mimicproof -- npx mimicproof mcp
claude mcp list
```

The second line shows `mimicproof` with `Connected` after it.

**Another AI tool:** look in its help for how to add a local "MCP server". The command is `npx mimicproof mcp`, and it has to run in the folder with your `mimicproof.config.yaml`. The AI tool starts this command itself, so you do not type it.

## Set the password, then start the AI tool

**Never tell the password to the AI tool.** Set it in your terminal, as in [step 7 of the README](../../README.md#test-your-own-site), and start the AI tool from that same terminal, in the folder with your `mimicproof.config.yaml`. Otherwise the password does not get to MimicProof.

```powershell
# Windows PowerShell
$env:MY_SITE_PASSWORD = 'your test password'
claude
```

```sh
# macOS, Linux
export MY_SITE_PASSWORD='your test password'
claude
```

Tell the AI tool only the name, `MY_SITE_PASSWORD`. The test then has that name in it, never the password. MimicProof tells the AI tool whether it is set, but never what is in it.

**If the AI tool says that `MY_SITE_PASSWORD` is not set**, it was started in another window, or before you set the password. Close it, and check the window where you want to start it. This does not show the password:

```powershell
# Windows PowerShell. It should say True
Test-Path env:MY_SITE_PASSWORD
```

```sh
# macOS, Linux. It should say yes
[ -n "$MY_SITE_PASSWORD" ] && echo yes
```

If it says `False`, or nothing at all, set the password in this window. Then start the AI tool from here.

## Say what to test

> Use mimicproof to write a test for my-site. Log in as test@example.com, with the password in MY_SITE_PASSWORD. Put a banana in the cart and order it. It has worked when "Your order is complete" comes up. The price should be $4.50. This is a test server.

- **Say what shows up when it has worked, and which values are right.** The screen may show the bug, so the AI tool must not take the right values from there.
- **Say whether this is a test server.** To save a test, all of its steps are done up to two more times. If they place an order, there are more orders.

## Allow it to see the app

The AI tool will soon tell you that it cannot see your app, and ask you to type this. **Open a new window of PowerShell or Terminal yourself**, go to the folder with your `mimicproof.config.yaml`, type it there, and answer `yes`:

```sh
npx mimicproof ai my-site
```

**Only you can answer this.** In a window that the AI tool has opened, the command does not ask. It shows you what to type in a window of your own. Until you have answered, the AI tool sees nothing of your app through MimicProof, and no app is opened for it.

| What you allow | It sees | It does not see |
|---|---|---|
| Names. This is what `yes` means if you change nothing | The names of buttons, links, fields and headings, and whether they are disabled, checked or filled in. An ID only if the name is not enough to find the element | Passwords that your tests use, what is typed into fields, all other text such as prices and messages, pictures of the screen |
| All text. For this, add `test_only: true` and `ai: text` under your app in `mimicproof.config.yaml`, and type the command again | All text on the screen, and the IDs of these texts | Passwords that your tests use, what is typed into fields, pictures of the screen |

- **With names only, it cannot see a wrong price.** It only learns whether the value that you gave is on the screen.
- **With names only, look at the report yourself, too.** It may have a note about something that could not be checked. If the note has text of the app in it, the AI tool does not get it.
- **A test may pass for the AI tool and fail for you.** Once the app shows a text with the typed words in it, such as "Hello Kim", MimicProof does not wait as long for a late answer of the server if an AI tool runs the test. Otherwise the time would tell the AI tool which words are on the screen. So run the test yourself before you rely on it.
- **An ID is not on the screen, but the AI tool may get it**, for example if there are several Delete buttons. Developers give elements an ID, as `data-testid` or `id`. If your app puts something personal in there, such as `user-kim@example.com`, the AI tool gets that, too. If you are not sure, ask a developer.
- **What stands in a box for longer texts, such as a comment, counts as typed.** The AI tool does not get it, even if you allow all text. Two things are different. Once the comment is posted, it is text on the page like any other. And some apps draw such a box themselves, for example a code editor, so that MimicProof cannot tell that people write in it. What is typed there counts as text on the screen.
- **Your answer counts for this app at this address, and only on this computer.** If you change the address in `mimicproof.config.yaml`, or move that file, you have to allow it again.
- **You can look up what the AI tool was shown.** It is in the folder `.mimicproof/ai`.
- **Give your test account a long password, not a PIN or a common word.** MimicProof does not give it to the AI tool. But it does not save a test that has the password written in it, and it hides the password wherever your app or a test file shows it. An AI tool that tries many short values could learn from this which one is right.
- **To turn it off**, type `npx mimicproof ai my-site --off`. `npx mimicproof doctor` shows what is allowed now.

### Let it type other values from the terminal

A test can type more than the password from your terminal, such as `type: { into: Email, env: MY_SITE_EMAIL }`. An AI tool can only type such a value into a field that asks for a password, unless you choose it for this app:

```sh
npx mimicproof ai my-site --env MY_SITE_EMAIL
```

If your tests already type such values, you are asked about them when you allow the app.

- **Choose only what the app needs.** The app may show or save what is typed. Without this limit, text on a page could ask the AI tool to type something else from your terminal, such as `DATABASE_URL`.
- **The password needs no permission.** If a name sounds like a secret, as `MY_SITE_PASSWORD` does, its value only goes into fields that ask for one. You cannot choose it here.
- **This only counts for steps that the AI tool writes itself.** The tests in your project type whatever they say. If your AI tool can change files, look through the tests that it has changed.

### What this does not cover

**The reports have everything in them, whatever you have allowed.** They have text and pictures of the screen, so there may be a price or a customer's name in them. Only the passwords that your tests use, and values from `env`, are hidden there. An AI tool that can open the files in your folder can open the reports in `mimicproof-report`, and the pictures in `.mimicproof`.

### If it runs a test in a terminal

MimicProof asks the AI tool to run tests through the connection. If the AI tool types `npx mimicproof test` in a terminal instead, the same limit counts there. Unless you have allowed all text, the output leaves out the text of the screen. It still says which step failed, where that step is, and why in general words:

```text
  FAIL  Check 1 item left: still there (10007ms)

    It is not on the screen as expected. What is there instead is not told here.
    The report tells why it failed.
    This step is in empty-entry.yaml:6
```

- **The report has the whole reason.** It only leaves out one thing if an AI tool has run the test. Some apps show an error such as `Unexpected token ... is not valid JSON`, with a piece of what the server sent. That can be a piece of a password. The report then says so, and has the command to run the test yourself.
- **The output is just as short if you send it to a file**, as in `npx mimicproof test order.yaml > log.txt`, or to another program. MimicProof cannot tell who reads it there.
- **MimicProof cannot always tell that it is an AI tool.** Some tools say so, such as Claude Code. One that does not say so, and types like a person, gets everything.

## Check the test before you use it

Before a test is saved, MimicProof runs it twice without the AI tool:

1. From the start, as it is. It has to pass.
2. Once more, with a wrong value in the last check. Now it has to fail there. This shows that the last check really checks something.

**It says nothing about the other checks.** Open the file and ask yourself: if the app were broken, which line would fail? [Checks that prove something](your-own-site.md#checks-that-prove-something) helps with that. Then run it yourself:

```sh
npx mimicproof test order.yaml
```

## Only a list of the screen

An AI tool that can use a terminal can also run `npx mimicproof look my-site` and write the test file itself. This needs no connection. The same answer counts for both: until you allow it, `look` shows the AI tool nothing.

**On a build server, `look` and `test` show everything**, unless an AI tool that says so has started them. MimicProof knows a build server by the environment variable `CI`, or by one of a few others that such servers set.
