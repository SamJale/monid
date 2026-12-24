# searchapi-connector (delta)

## ADDED Requirements

### Requirement: SearchApi provider definition
The searchapi provider SHALL declare name `searchapi`, `request.baseUrl`
`https://www.searchapi.io/api/v1`, auth `presets.auth.bearer()`, a single
`default` credit pool labelled "SearchApi searches", a provider-level
`output.fromResponse` that removes inline images, and a provider-level
`output.fromError` that reads `error`, then `message`, from the error body.

#### Scenario: Catalog surface
- **WHEN** the bundle is compiled
- **THEN** exactly these 16 ids exist under `searchapi`: `google/search`,
  `google/ai-mode`, `google/news`, `google/maps`, `google/maps/reviews`,
  `google/local`, `google/shopping`, `google/scholar`, `google/trends`,
  `google/ads-transparency`, `bing/search`, `youtube/search`,
  `youtube/video`, `youtube/transcript`, `amazon/search`,
  `instagram/profile`

### Requirement: Engine pinned per endpoint
Each endpoint SHALL send `GET /search` with its own `engine` value added by
`input.toRequest`, and its query schema SHALL be strict, so `engine` and
unknown keys from the caller are rejected as `INVALID_INPUT`.

#### Scenario: Caller sets engine
- **WHEN** a `searchapi#google/search` run passes `engine: "bing"`
- **THEN** the run is rejected with `INVALID_INPUT`

### Requirement: Per-call billing
Every endpoint SHALL consume 1 `default` credit per 2xx call, including a
200 whose body carries an `error` string instead of results (the vendor
bills that search). A non-2xx SHALL settle at zero.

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

### Requirement: No inline image reaches the caller
The provider SHALL declare one `output.fromResponse` for every searchapi
endpoint. It SHALL drop a field or list item that is only a `data:image/...`
address with data, and SHALL leave the address empty where the image is part
of a longer text. Everything else SHALL pass through unchanged.

#### Scenario: Recorded responses
- **WHEN** the google/search, google/news and google/local fixtures replay
- **THEN** the output is the recorded body without its inline favicons,
  thumbnails and images

#### Scenario: Image inside a longer text
- **WHEN** a response field has `<img src="data:image/png;base64,iVBO...">`
- **THEN** the output has `<img src="">`

#### Scenario: Text about the format
- **WHEN** a response shows `data:image/jpeg;base64,{base64_image}` in a code
  sample
- **THEN** the text is unchanged
