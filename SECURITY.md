# Security and data handling

WooMove Planner is an offline diagnostic and candidate-file generator. It never
executes imports, makes HTTP requests, reads browser accounts, or touches shop
databases. The page has no server component, no external scripts, and no
persistent application storage. A file is read only after the user explicitly
selects it. The original inputs are not modified.

Do not load orders, customer exports, credentials, or personal data. The parser
refuses common order/contact/customer headers, but cannot identify all possible
private values. Preview and export only data the user is authorized to process.
Product names, SKUs, prices and counts can be commercially sensitive.

The parser enforces input size/row/column/cell limits. CSV-origin text is placed
in the DOM as text, never as HTML. Formula-like report cells and identifier fields use a literal text: prefix; candidate files block formula-like identity/name/attribute values
instead of silently changing them. This is not a universal spreadsheet
sanitizer. Use a text viewer or JSON for untrusted reports. Exported files are
local and not automatically shared.

A green plan is not certification of any real import: snapshots can be stale,
site extensions differ, and current store state is unknown. Back up both stores,
test prepared candidate files on a staging clone, verify draft status and
parent/variation behavior, and re-export before any later import stage. Never
use output on a live store without an independent review. No auto deletion,
reparenting, publishing, or transaction functions are provided.

Report issues with tiny, fictional product-only examples; do not post actual
merchant exports, financial records or customer information.
