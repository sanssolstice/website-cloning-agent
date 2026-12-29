# First-run handoff (no key, no paid service)

On Windows or Linux, install Node 24 and Git. Then run each command in a
terminal. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if script
execution policy blocks the corresponding command.

```sh
git clone --single-branch --branch upgrade/functional-reconstruction https://github.com/sanssolstice/website-cloning-agent.git
cd website-cloning-agent
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium
npm run check:setup
npm run dev
```

For Linux missing browser system libraries, see the setup guidance in the
[README](../README.md#start-locally). No model, Docker, .env file or account
is required. The application must remain on loopback.

1. Open http://127.0.0.1:3000. Click **Try built-in offline demo**. It runs
   the real pipeline using original synthetic HTML and no live source or
   model request. Wait for the local verification report.
2. Search for **Field notes** in the preview. Select **Download standalone
   HTML**; open the downloaded file in a normal browser (not the preview).
3. Search again, save Field notes, and check **Choose a note**. Reload the
   same file. Open Saved and confirm the item and checklist state persisted.
   The in-app sandbox is intentionally unable to persist state.
4. Return to the app and choose **Fill task app URL**, then **Reconstruct**
   after reviewing the permission notice. This step actually retrieves the
   public TodoMVC example. Create and complete a task in its local export;
   download, reload and confirm it persists.

The first three steps work without a source website connection after
installation; the fourth requires Internet access. Both the public source
and your generated export can differ in appearance or available functions.

## Optional independent tester exercise

Give these instructions to a willing first-time tester without coaching.
Ask them to report their OS, Node version, time to their first export,
whether state survives reload, and one intentional limitation they
understand. Record the first blocker in their own words, fix or document it,
and ask them to retry. Never ask them to supply keys, private URLs or account
content. CI independently tests the first-run route, not human comprehension;
this human handoff must be done before claiming usability validation.

## If a reconstruction fails

The dashboard keeps the last completed prototype in the current tab. A
banner identifies it as a previous result while a new request is running
or after a failure; its downloads still belong to that previous result.
Check the error and input, then retry manually. No automatic retry or
model request is made to recover an interrupted request. If connection
errors persist, check the local server terminal and rerun
`npm run check:setup`. Download an export before closing the tab: this
dashboard does not persist results across refreshes.
