# Tasks: add-searchapi-scrape

## 1. Vendor surface

- [x] 1.1 Read the request body, the limits and the errors from the vendor
      docs, and check them against the live API (the `https://` rule, the
      wait fields, what each `mode` refuses)

## 2. Connector

- [x] 2.1 `endpoints/scrape/` (`searchapi#scrape`): strict body, `mode` and
      `formats` defaults, `CREDIT` leaf settled on `scrape_metadata.credits`
- [x] 2.2 `provider.ts`: summary, description, categories and notes name
      the scrape

## 3. Tests and lock

- [x] 3.1 Record four `searchapi#scrape` answers with a vendor key and trim
      them into `connectors/searchapi/fixtures/`
- [x] 3.2 `endpoints/scrape/endpoint.test.ts`: the bill of each answer, the
      estimate, the defaults on the wire, the schema gate, a gated live test
- [x] 3.3 `deno task ids:check --update`
- [x] 3.4 `deno task check && deno task ids:check && deno task test` pass
      with no network
