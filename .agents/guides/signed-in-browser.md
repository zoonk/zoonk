# Working in the owner's signed-in Chrome

Store consoles, YouTube Studio and other sites with no API for the job are driven in the owner's own signed-in Chrome. The owner and several agents use it at once, so nobody waits for it and nobody asks the owner to stop using it.

**Work in a hidden window of your own.** Computer Use drives only the window in front, so two agents using it pull Chrome from each other and from the owner. The ChatGPT extension drives any tab in the background: Codex reaches it through its browser runtime's `extension` backend, and an agent on another harness hands the job to a Codex one.

```js
// `browser` comes from agent.browsers.list(): the extension browser with Zoonk's profile
const management = await browser.capabilities.get("management");
const hidden = await management.windows.create({ focused: false });
const opened = await browser.user.openTabs();
const tab = await browser.user.claimTab(opened.find(({ id }) => id === String(hidden.tabs[0].id)));

// Uploading: wait for the chooser first, then click the page's upload control
const chooser = tab.playwright.waitForEvent("filechooser", { timeout: 10_000 });
await uploadControl.click();
await (await chooser).setFiles(["/absolute/path/picture.png"]);
```

- `tabs.content` fails on this backend, and pages must be `http:` or `https:`. Neither means the background doesn't work.
- Never claim, raise, navigate or close a window you didn't create, and never bring yours to the front: the page there may hold the owner's or another agent's unsaved work.
- When a call fails, list the browsers and try once more, then log where you stopped and report the error. Don't fall back to Computer Use.
- Uploads need **Allow access to file URLs** in the extension's details on `chrome://extensions`. Only the owner turns it on.
- Several agents can split one job when each has its own page to save, such as one store listing each. Give each its own log.
- A sign-in page, a password or a code is the owner's: stop there and say which site asked.
