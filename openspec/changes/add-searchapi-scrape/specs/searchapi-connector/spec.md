# searchapi-connector (delta)

## ADDED Requirements

### Requirement: Web page scrape endpoint
`searchapi#scrape` SHALL call `POST /scrape` with a strict body: `url`
(`https://` only) and optional `mode`, `formats`, `wait_for`, `wait_until`,
`wait_ms`, `country`, `session_id`, `method`, `body`, `headers` and
`cookies`. It SHALL send `mode` `auto` and `formats` `["markdown"]` unless
the caller sets them.

#### Scenario: Defaults reach the wire
- **WHEN** a run passes only `url`
- **THEN** the request body is that `url` with `mode` `auto` and `formats`
  `["markdown"]`

#### Scenario: Values the vendor refuses
- **WHEN** the body has an unknown key, `zero_retention`, an `http://` url,
  an empty `formats` or a `wait_ms` over 15,000
- **THEN** the run fails with `INVALID_INPUT` and no request is sent

### Requirement: A scrape settles on the vendor's meter
`searchapi#scrape` SHALL be a `PER_UNIT` leaf in `CREDIT` units at 1
`default` credit each. Its evidence SHALL be `scrape_metadata.credits`, read
strictly, and its `usage.consolidate` SHALL claim the same number and take it
out of the output. The estimate SHALL hold 5 unless `mode` is `http`, which
holds 1.

#### Scenario: No browser
- **WHEN** a page is read without a browser
- **THEN** usage is `{credits: {default: 1}, evidence: {CREDIT: 1}}`

#### Scenario: Auto mode needs a browser
- **WHEN** a run in auto mode is answered by a browser
- **THEN** usage is `{credits: {default: 5}, evidence: {CREDIT: 5}}`

#### Scenario: The site itself answers 5xx
- **WHEN** the vendor returns 200 with `target.status` 500 and a meter of 0
- **THEN** `isProviderError` is false and usage is
  `{credits: {}, evidence: {CREDIT: 0}}`

#### Scenario: The scrape fails
- **WHEN** the vendor returns 502 `target_unreachable`
- **THEN** `isProviderError` is true, usage is `{credits: {}, evidence: {}}`
  and the message is the vendor's `error`

## MODIFIED Requirements

### Requirement: SearchApi provider definition
The searchapi provider SHALL declare name `searchapi`, `request.baseUrl`
`https://www.searchapi.io/api/v1`, auth `presets.auth.bearer()`, a single
`default` credit pool labelled "SearchApi searches", a provider-level
`output.fromResponse` that removes inline images, and a provider-level
`output.fromError` that reads `error`, then `message`, from the error body.

#### Scenario: Catalog surface
- **WHEN** the bundle is compiled
- **THEN** exactly these 17 ids exist under `searchapi`: `google/search`,
  `google/ai-mode`, `google/news`, `google/maps`, `google/maps/reviews`,
  `google/local`, `google/shopping`, `google/scholar`, `google/trends`,
  `google/ads-transparency`, `bing/search`, `youtube/search`,
  `youtube/video`, `youtube/transcript`, `amazon/search`,
  `instagram/profile`, `scrape`

### Requirement: Engine pinned per endpoint
Each search endpoint SHALL send `GET /search` with its own `engine` value
added by `input.toRequest`, and its query schema SHALL be strict, so `engine`
and unknown keys from the caller are rejected as `INVALID_INPUT`.

#### Scenario: Caller sets engine
- **WHEN** a `searchapi#google/search` run passes `engine: "bing"`
- **THEN** the run is rejected with `INVALID_INPUT`

### Requirement: Per-call billing
Every search endpoint SHALL consume 1 `default` credit per 2xx call,
including a 200 whose body carries an `error` string instead of results (the
vendor bills that search). A non-2xx SHALL settle at zero.

#### Scenario: Happy settle
- **WHEN** a `searchapi#google/search` run returns 200 with results
- **THEN** usage is `{credits: {default: 1}, evidence: {CALL: 1}}`

#### Scenario: No results
- **WHEN** a `searchapi#google/search` run returns 200 with `error`
  "Google didn't return any results."
- **THEN** usage is `{credits: {default: 1}, evidence: {CALL: 1}}`

#### Scenario: Provider error
- **WHEN** a run returns 401 `{error: "Invalid API key."}`
- **THEN** usage is `{credits: {}, evidence: {}}` and the message is
  "Invalid API key."
