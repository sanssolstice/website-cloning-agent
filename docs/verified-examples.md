# Try the functional reconstruction beta

These are reproducible examples for the **local, permissioned** workflow. They
exercise the supported independent interactions, not reproduction of source
code, protected media, user accounts or exact backend behavior.

1. Follow the [installation guide](../README.md#start-locally).
2. Run `npm run check:setup`. Fix any reported local dependency/browser issue.
3. Run `npm run dev` and open http://127.0.0.1:3000.
4. Enter one of the URLs below. Read both the source coverage and local
   verification report. Try the requested interaction, then download the HTML.
5. Open the downloaded file in a fresh Chromium profile while offline.
   Verify the applicable local workflow, and reload the *same* file path
   to test persistence if applicable.

| Public example | Expected independent functionality | Important limitation |
| --- | --- | --- |
| [Books to Scrape](https://books.toscrape.com/) | Browse observed product labels, open details, add an item to cart, place simulated order, save an item offline | Observed public labels only; synthetic prices, not original inventory or checkout |
| [Quotes to Scrape](https://quotes.toscrape.com/) | Browse author-label records, search, local saved list, pagination, detail outlines and observed navigation | No quote bodies; local data and layout are approximate |
| [TodoMVC](https://todomvc.com/examples/closure/) | Empty task list; create two tasks, complete one, filter completed, clear completed, reload | No source task data or source script parity |
| [W3C ARIA tabs example](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/examples/tabs-manual/) | Click an observed tab, use Home and Left/Right arrow keys, verify one local panel is selected | Public tab labels only; independent automatic activation and placeholder panels, not original panel content |
| [JavaScript Quotes sandbox](https://quotes.toscrape.com/js/) | Default capture reports limited source coverage; experimental Linux worker can recover additional author labels with separate permission | Default static mode cannot run source scripts; isolated worker is opt-in and cannot fetch arbitrary APIs or assets |

Historical verification checkpoint: [GitHub Actions run 51916805111](https://github.com/sanssolstice/website-cloning-agent/actions/runs/51916805111)
on commit `f32d5c254fa385c7a47bc2eaba868494723fbe1b` passed the
Linux and Windows regression jobs plus the restricted renderer job, including
the live URL tests for the above examples. Subsequent changes require their
own run. CI uses the model-disabled baseline.

The subsequent [catalog verification run 51998016147](https://github.com/sanssolstice/website-cloning-agent/actions/runs/51998016147)
on commit `9d8cf303174c4d96e2ad6bf24203fcc022f6a19d` passed both
Windows and Linux direct-URL tests with observed catalog labels, matching
four-column desktop and two-column mobile collection layouts, offline cart
persistence and a simulated order. Prices remain independent demo values.

[Editable ZIP verification run 52025338060](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52025338060)
on commit `42661ebc8122fb8e4d5a2d0c79e78b05639f3673` passed both
Windows and Linux download, extraction, independent local server startup,
saved-item persistence and data-file edit workflows, plus live catalog ZIP
checks.

A new independent arithmetic example is [Basic Calculator](https://mayn18.github.io/Basic-Calculator/)
([project repository with MIT declaration](https://github.com/Mayn18/Basic-Calculator)).
Local observation of its public HTML recovered a complete visible keypad
without executing source JavaScript. The independent export computes basic
arithmetic, handles division by zero and accepts keyboard controls; the
[direct-URL CI gate passed in run 52051909203](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52051909203), including the independent offline keypad, keyboard and error-handling checks.

These examples do not establish arbitrary URL support or accuracy for
unseen production websites. Model-assisted planning remains mock-tested
unless an authorized provider benchmark is run. See the
[acceptance checklist](beta-release-checklist.md) for release gates.

The [W3C sortable table demonstration](https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/) is a new direct-URL gate for the table module ([live CI passed](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52102052861)). Only column labels and sortable-header controls are observed; rows are independently generated sample data.

The [Kanban Board demo](https://vermamayank0412-lgtm.github.io/kanban-board/) ([repository with MIT declaration](https://github.com/vermamayank0412-lgtm/kanban-board)) passed the [full direct-URL regression CI](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52134645635): create a task on an empty local three-lane board, drag it to In Progress, move it to Done by the status control, and verify persistence offline.

[Visual palette verification](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52161103934) passed the full regression and strict public Kanban color checks. The next secondary-page upgrade adds independent search and saved-label persistence on linked public quote-tag pages, without importing source quotation bodies or source actions ([independent CI passed](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52188464526)).

[Network deadline regression](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52218409369) passed Windows and Linux, including an owned slow HTTP response, abandoned redirect and error response cleanup, and recovery on the next request. This does not guarantee availability of an arbitrary remote site.

The [W3C disclosure FAQ example](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-faq/) was newly tested by observing a locally downloaded copy of its public HTML. Four visible topics were recovered, the content profile was selected, and independent keyboard/click activation passed. No source answer bodies were imported. The [independent direct-URL CI gate passed](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52286718392).

## Holdout tests for incomplete source coverage

Two different public APG examples, [select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/) and [rating slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/examples/slider-rating/), are intentionally **not** claimed as reconstructed widgets. Local observation of their downloaded HTML initially missed the zero-geometry combobox when its CSS/scripts were unavailable. The revised semantic count reports one unsupported selection control and one unsupported range control respectively; the independent export passes its own local checks and displays the limitation. The local direct-URL attempt encountered DNS resolution failure. The [independent direct-URL CI step passed in run 52511734301](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52511734301). This verifies limitation detection and independent local checks, not the implementation of the source widgets.

The original dropdown options, current values and slider state are not part of the reconstructed widget. These are negative/partial-coverage tests, not additional successfully cloned source behaviors.

New holdout: [W3C accordion form example](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/examples/accordion/). The expected behavior is an honest **partial coverage** result identifying unmapped source disclosures/accordions, not a reproduction of the form or its submission rules. The downloaded HTML observation passed local export verification and offline mobile checks. Direct capture remains a separate CI gate.
