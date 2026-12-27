# WooMove Planner

[**Try the live demo →**](https://cpunotfind.github.io/woomove-planner/) · [Download offline release](https://github.com/CPUNOTFIND/woomove-planner/releases/tag/v0.1.1)

Try the fictional broken-import sample: inspect BAG-100-RED, change its parent to BAG-100, and recheck. Hosted demo uses samples and review reports only; download offline for real catalog files and staging candidates.

**Move products, not mistakes.**

A local, editable migration review workspace for moving WooCommerce product catalogs between stores. Compare two CSV exports, verify product and variation identities, and generate a staged candidate plan without connecting to either shop.

![WooMove Planner workspace — fictional demo](docs/demo-preview.png)

### 30-second demo — no installation

1. Download or clone this repository and open **`index.html`** in a current browser.
2. The fictional demo loads automatically. Selecting the first real file clears both fictional snapshots, so it cannot accidentally be compared with demo products. Click **Findings** to inspect a source ID collision; note that target SKU matching keeps the target's unrelated product.
3. Click **Try a broken import**. Edit the source row with the unresolved parent and set Parent to `BAG-100`. The plan is recomputed immediately.
4. Review the resulting decisions, download the review reports, or confirm the staging-only warning to generate candidate CSVs.

No account, package download, API key, server, database or external dependency is required. A staged copy of the shop is still necessary to verify real WooCommerce behavior.

## Why this tool?

A valid CSV can still be unsafe to import. A product ID is specific to a WordPress database. Reusing a source store's ID can overwrite an unrelated target product; a variation's parent reference can also be wrong after a move.

```text
    SOURCE STORE                    TARGET STORE
    ID 101 / BAG-100  ── exact SKU ─▶ ID 500 / BAG-100
       └─ variant Parent id:101      └─ candidate Parent id:500

                                      ID 101 / KEEP-PEN  ← retain
```

WooMove uses exact SKU identity by default, not numeric source IDs. It makes explicit matching decisions and parent-link remapping visible before anything is exported. It never imports, deletes, publishes, or accesses a store.

## Real workflow

1. Export products from the **source** and the **target** using WooCommerce Products → Export. Include every product/variation in the target and all necessary attributes. Save a backup and verify both exports' currency and timestamp.
2. Load both UTF-8, comma-separated files. Required columns: `Type`, `SKU`, `Name`; a nonempty target requires its actual exported `ID`. Regular-price updates require both target price columns, stock updates require the target Stock column, and variations require an exact `Parent` plus complete attributes (including explicit global flags).
3. Review create/update/keep/blocked and target-only decisions. A case-only SKU match requires an explicit selection; a manual mapping always retains the target SKU and ID. In-memory editing does not alter either original file.
4. Select the scalar update fields you actually intend to change. Blank source values never clear existing fields.
5. Export the **review CSV**, **findings CSV**, or **JSON plan**. These are not WooCommerce import files.
6. Only after every blocking finding is resolved and you explicitly acknowledge the staging-only warning, the tool offers separate **candidate CSVs**:
   - `01-create-products-DRAFT.csv`: new simple/variable parent products, **without source IDs**.
   - `02-create-variations-DRAFT.csv`: new variations linked by verified target `id:...` or the SKU of a new parent.
   - `03-update-name.csv`, `04-update-regular-price.csv`, `05-update-stock.csv`: only selected nonblank changes, one field per file, using the verified **target** ID and SKU.

On a backed-up **staging** store, import base creations first with Update existing products unchecked; verify actual draft state and parent attributes, re-export the target and re-run the plan before attempting variations. Import scalar update candidates with Update existing products checked. Confirm mappings in the official importer and inspect representative records. Stop on any mismatch or unexpected behavior; never assume successful import from a local preflight alone.

### What it handles

| Check | Behavior |
| --- | --- |
| Source ID also exists under a different target SKU | Review warning; source ID discarded |
| Repeated SKU or case/Unicode compatibility lookalikes within a snapshot | Block |
| Case/Unicode-equivalent across snapshots | Require explicit exact target mapping |
| Missing/not-variable parent; duplicate variation combination | Block |
| Variation would move to a different existing target parent | Block |
| Unsupported product type or changing existing product type | Block relevant migration |
| Existing parent attribute mismatch or case/Unicode-lookalike option values | Block; no automatic option rewriting |
| Target already has same option combination under another SKU | Block |
| Blank source update field | Keep target field; never clear |
| Regular price would conflict with active target sale price | Block |
| Stock quantity | Off by default; explicit opt-in |
| Target-only products | Retain; never delete |
| Contact/order export headers | Refuse file before building product rows |

New files request draft status (`Published=-1`), but WooCommerce version, extensions, and site settings can affect actual behavior. A draft request is **not a guarantee that a variation under an existing parent will be hidden**. Test on staging first.

### Deliberate scope

This is **not a full product migration engine**. It covers the built-in WooCommerce product CSV format, simple products, variable parents, and variations with complete explicit option combinations. It does not support Shopify CSVs, wildcard variation attributes, bundles/grouped/external files, custom metadatas, images, descriptions, shipping/tax rules, product URLs, order/customer exports, live inventory synchronization, automatic deletion/reparenting, SKU renaming, real payments, or importing into a shop. The candidate files intentionally carry only the listed base identity/attribute/price fields, not every source column. Stock is never included in creation files; a target's existing stock handling may change if you explicitly opt in to stock updates. Sale-price differences on existing products are review-only; blank changes are not exported. If preserving exact source fields matters, use a full migration solution instead.

Prices use plain nonnegative decimal text, not currency symbols or locale separators; stock accepts only nonnegative whole numbers. IDs and SKUs are treated as strings, preserving leading zeroes in SKUs. Product identity is strict (not fuzzy name matching). Files are limited to 5 MiB each, 10,000 rows, 120 columns, 64 KiB per cell and 10 attribute groups. Use current browser versions for the offline UI.

### Data and privacy

Every calculation happens in browser memory. No network calls, tracking, service worker, persistent browser storage, credentials or third-party scripts. The Content Security Policy disables network connections. Raw product exports and output reports may contain commercial information; keep them private. Review CSVs use an explicit text: prefix for identity and formula-like cells, but spreadsheet programs differ: prefer the JSON report or a text viewer for untrusted content. Candidate CSVs do not intentionally rewrite formula-like product fields; blocked source values require review. The app refuses common customer/order/contact headers, not a guaranteed PII classifier.

## Development

Core functions are reusable from Node or the browser:

```js
const W = require("./src/core.js");
const source = W.parseCSV(sourceCsvText);
const target = W.parseCSV(targetCsvText);
const plan = W.analyze(source, target, {updateFields: ["Name", "Regular price"]});
console.log(plan.counts, plan.ready);
```

Run the offline tests with Node 18+ (no npm dependency install):

```sh
npm test
```

The project includes a GitHub Actions matrix for Windows/Linux/macOS and three Node versions. The optional `tests/browser_smoke.py` exercises the actual local browser entry point, including fixture editing, downloads, malformed UTF-8, demo isolation, hostile markup, and a mobile viewport. Run it in a test environment with Playwright and a local Chromium installation; e.g. `WOOMOVE_CHROMIUM=/path/to/chromium python tests/browser_smoke.py`. It writes only the three synthetic screenshots under `docs/`. The desktop, [blocked example](docs/blocked-preview.png), and [mobile example](docs/mobile-preview.png) were captured with Chrome for Testing 151.0.7922.34. The examples are entirely fictional. No real WooCommerce store or plugin version has been used in testing.

## Related tools and research

WP All Import and WooCommerce's built-in importer handle real store imports; WooMove is the narrower cross-store identity review and staging planner. Shopify-specific preflight tools are also available but solve a different platform's import semantics. See [real developer reports, official protocol references and scope comparisons](docs/research.md).

Released under the [MIT License](LICENSE). Independent project; not affiliated with or endorsed by WooCommerce, Automattic or Shopify. Contributions are welcome using small synthetic product-only examples.
