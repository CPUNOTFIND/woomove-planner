# Why cross-store product identity matters

These public reports describe real import failure classes, not endorsements or proof that any bug is still unfixed. The demo and tests use newly created fictional records rather than issue attachments or real merchant data.

| Public issue | Relevance |
| --- | --- |
| [WooCommerce #37437](https://github.com/woocommerce/woocommerce/issues/37437) | A merchant reported that changing a parent and child SKU together could remove variants. WooMove does not rewrite matched SKU identities or automatically reparent. |
| [WooCommerce #40274](https://github.com/woocommerce/woocommerce/issues/40274) | A product export could fail to re-import due to invalid product and duplicate SKU / ID conflicts. WooMove treats source IDs as source-only and checks uniqueness. |
| [WooCommerce #18792](https://github.com/woocommerce/woocommerce/issues/18792) | Across two sites, numeric IDs are not portable and child-to-parent ID relationships can break. WooMove explicitly resolves source Parent references before mapping to target IDs or target parent SKU. |
| [WooCommerce #24939](https://github.com/woocommerce/woocommerce/issues/24939) | An importer can create a new variant instead of updating the intended existing one. WooMove checks exact SKU and parent option signatures, blocks duplicate combinations and refuses fuzzy ID matching. |
| [WooCommerce #25934](https://github.com/woocommerce/woocommerce/issues/25934) | Merchants encountered difficulty with CSV-based parent/variation attribute updates. WooMove leaves existing option changes for manual review. |

## Official guidance

- [WooCommerce Product CSV Importer and Exporter](https://woocommerce.com/document/product-csv-importer-exporter/): use exported product ID or SKU for updates; child variations need proper parent and attribute references. Version-dependent importer behavior means a staging trial is essential.
- [WooCommerce built-in product CSV schema](https://github.com/woocommerce/woocommerce/wiki/Product-CSV-Import-Schema): ID, Type, SKU, Parent (`id:123` or SKU), Published, regular/sale prices, stock and attribute column formats.
- [WooCommerce CLI product import](https://developer.woocommerce.com/docs/wc-cli/wc-cli-commands/wc-product-import/): existing product update mode matches ID or SKU.
- [Shopify product CSV import](https://help.shopify.com/en/manual/products/import-export/import-products/) documents different handle-based and blank-field semantics, which is one reason this tool is intentionally WooCommerce-specific.

## Alternative products / existing capability

| Product | Real scope | WooMove's narrower focus |
| --- | --- | --- |
| WooCommerce core Product CSV importer/exporter | Built-in real product export, import, field mapping, update and variation handling | Offline before/after cross-store identity review; no database write. |
| [WP All Import](https://www.wpallimport.com/documentation/import-variable-products-woocommerce/) | Actual WordPress import plugin, configurable parent/child mapping and field updates, richer formats | No WordPress setup, plugin/account/credential, or import engine; small browser planning and testing artifact. |
| [preflight-kit](https://github.com/q00tar00/preflight-kit) | Shopify product-CSV validator (its own README describes its license as source-available, not open source); has a web checker and CLI | WooCommerce parent and target ID translation, not a Shopify format validator. |
| [shopify-csv-change-guard](https://github.com/sticattox/shopify-csv-change-guard), MIT | Shopify before/after catalog review to spot unintended edit semantics | A source/target WooCommerce migration plan, strict identity and separate stage files, not Shopify overwrite semantics. |

WooMove is an independent implementation. No existing code, issue payloads, merchant data, or distinct branding assets were copied. These cases demonstrate a practical debugging need, not adoption or an estimate of future GitHub stars.
