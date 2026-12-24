# Proposal: add-searchapi-scrape

## Why

The `searchapi` connector finds pages; an agent then has to read them.
SearchApi has a Web Scraping API on the same key and the same pool of
searches (https://www.searchapi.io/docs/scrape-api): one
`POST /api/v1/scrape` that returns a page as Markdown or HTML and, in auto
mode, opens a browser only when the page needs one. Submitted by the
vendor.

## What Changes

- **connectors/searchapi/endpoints/scrape**: `searchapi#scrape`
  (`POST /scrape`). The strict body mirrors the vendor docs. It states two
  defaults: `mode` `auto`, the vendor's own, because the estimate reads it,
  and `formats` `["markdown"]`, where the vendor's is html, because the
  HTML of a page was 5 to 50 times longer than its Markdown on the 12
  sites measured on 2026-12-24.
- **connectors/searchapi/provider.ts**: the summary, the description, the
  categories and the notes name the scrape. The provider's
  `output.fromResponse` already takes inline images out of every response,
  so scraped pages come without them too.
- Four recorded fixtures: a page, a page that needed a browser, a page
  whose site answers 500, and a site that cannot be reached.

## Billing

A scrape draws 1 search, or 5 when a browser answered, and the response
says which in `scrape_metadata.credits`. In auto mode the input cannot
tell, so the estimate holds 5 unless `mode` is `http`. The evidence is that
meter, read strictly, so a 0 (the site itself answered 5xx) settles at
zero; `usage.consolidate` claims the same number and lifts it out of the
payload. A failed scrape is a non-2xx and draws nothing.

The 16 search endpoints keep their flat 1 search per call.

## Capabilities

- `searchapi-connector` (modified).

## Non-goals

- `zero_retention`: the vendor accepts it on Enterprise accounts only.
- Screenshots, crawling, extraction to a schema, PDFs and images: the
  vendor's scrape API does not have them.

## Impact

One new id in `connectors/ids.lock.json`. The search endpoints do not
change. No schema, engine or compiler change, so the version stays.

SearchApi turns the Scrape API on per account. The account behind the key
needs it, or `searchapi#scrape` answers 403 `not_enabled`.
