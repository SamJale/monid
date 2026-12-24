import { assertEquals, assertRejects } from "@std/assert";
import { fromFileUrl } from "@std/path";
import type { Json, RunInput } from "@shared/core";
import { directTransport, Engine } from "@monid/connector-engine";
import {
    assertInputAccepted,
    estimateEndpoint,
    liveSkip,
    loadFixture,
    runEndpoint,
    testSealedUnit,
} from "@shared/testing";

const ID = "searchapi#scrape";
const URL_ = "https://example.com";
const fixtures = fromFileUrl(new URL("../../fixtures/", import.meta.url));

Deno.test(`${ID} without a browser (recorded): 1 search, the meter leaves the payload`, async () => {
    const unit = await testSealedUnit(ID);
    const fixture = await loadFixture(`${fixtures}scrape-ok.json`);
    const result = await runEndpoint({
        unit,
        input: { body: { url: URL_, mode: "http" } },
        mode: "replay",
        fixture,
    });
    assertEquals(result.httpStatus, 200);
    assertEquals(result.isProviderError, false);
    assertEquals(result.usage, {
        credits: { default: 1 },
        evidence: { CREDIT: 1 },
    });
    const expected = structuredClone(fixture.calls[0].res.body) as {
        scrape_metadata: { credits?: number };
    };
    assertEquals(expected.scrape_metadata.credits, 1);
    delete expected.scrape_metadata.credits;
    assertEquals(result.output, expected as Json);
});

Deno.test(`${ID} auto mode that needed a browser (recorded): 5 searches`, async () => {
    const result = await runEndpoint({
        unit: await testSealedUnit(ID),
        input: { body: { url: "https://crates.io/crates/serde" } },
        mode: "replay",
        fixture: await loadFixture(`${fixtures}scrape-browser-ok.json`),
    });
    assertEquals(result.isProviderError, false);
    assertEquals(result.usage, {
        credits: { default: 5 },
        evidence: { CREDIT: 5 },
    });
    const output = result.output as Record<string, Record<string, unknown>>;
    assertEquals(output.scrape_metadata.mode, "browser");
});

Deno.test(`${ID} the site itself answers 500 (recorded): free, told by target.status`, async () => {
    const result = await runEndpoint({
        unit: await testSealedUnit(ID),
        input: { body: { url: "https://httpbin.org/status/500" } },
        mode: "replay",
        fixture: await loadFixture(`${fixtures}scrape-site-error.json`),
    });
    assertEquals(result.httpStatus, 200);
    assertEquals(result.isProviderError, false);
    assertEquals(result.usage, { credits: {}, evidence: { CREDIT: 0 } });
    const output = result.output as Record<string, Record<string, unknown>>;
    assertEquals(output.target.status, 500);
});

Deno.test(`${ID} provider error (recorded 502): zero usage, vendor message`, async () => {
    const result = await runEndpoint({
        unit: await testSealedUnit(ID),
        input: { body: { url: "https://mock.httpstatus.io/503" } },
        mode: "replay",
        fixture: await loadFixture(`${fixtures}scrape-error.json`),
    });
    assertEquals(result.httpStatus, 502);
    assertEquals(result.isProviderError, true);
    assertEquals(result.usage, { credits: {}, evidence: {} });
    assertEquals(
        (result.output as Record<string, unknown>).message,
        "The website, or a page it redirected to, could not be reached. " +
            "You were not charged.",
    );
});

Deno.test(`${ID} provider error (401): zero usage, vendor message`, async () => {
    // the shared 401 response, replayed against this endpoint's own request
    const ok = await loadFixture(`${fixtures}scrape-ok.json`);
    const error = await loadFixture(`${fixtures}provider-error.json`);
    const result = await runEndpoint({
        unit: await testSealedUnit(ID),
        input: { body: { url: URL_ } },
        mode: "replay",
        fixture: {
            ...error,
            calls: [{ ...error.calls[0], req: ok.calls[0].req }],
        },
    });
    assertEquals(result.httpStatus, 401);
    assertEquals(result.isProviderError, true);
    assertEquals(result.usage, { credits: {}, evidence: {} });
    assertEquals(
        (result.output as Record<string, unknown>).message,
        "Invalid API key.",
    );
});

Deno.test(`${ID} estimate: holds the browser price unless mode is http`, async () => {
    const unit = await testSealedUnit(ID);
    for (
        const [mode, credits] of [
            [undefined, 5],
            ["auto", 5],
            ["browser", 5],
            ["http", 1],
        ] as const
    ) {
        const usage = await estimateEndpoint(unit, {
            body: { url: URL_, ...(mode === undefined ? {} : { mode }) },
        });
        assertEquals(usage, {
            credits: { default: credits },
            evidence: { CREDIT: credits },
        }, `mode ${mode}`);
    }
});

Deno.test(`${ID} on the wire: auto mode and Markdown unless the caller asks otherwise`, async () => {
    const page = (await loadFixture(`${fixtures}scrape-ok.json`)).calls[0].res;
    const sent: unknown[] = [];
    const loaded = await new Engine({
        transport: directTransport({
            params: () => Promise.resolve({ apiKey: "test-key" }),
            fetch: (input, init) => {
                sent.push({
                    url: String(input),
                    method: init?.method,
                    auth: new Headers(init?.headers).get("authorization"),
                    body: JSON.parse(String(init?.body)),
                });
                return Promise.resolve(Response.json(page.body));
            },
        }),
    }).load(await testSealedUnit(ID));
    const asked = { url: URL_, mode: "http", formats: ["html", "markdown"] };
    await loaded.run({ body: { url: URL_ } });
    await loaded.run({ body: asked });
    const request = {
        url: "https://www.searchapi.io/api/v1/scrape",
        method: "POST",
        auth: "Bearer test-key",
    };
    assertEquals(sent, [
        {
            ...request,
            body: { url: URL_, mode: "auto", formats: ["markdown"] },
        },
        { ...request, body: asked },
    ]);
});

Deno.test(`${ID} schema gate: unknown keys and values the vendor refuses`, async () => {
    const unit = await testSealedUnit(ID);
    const fixture = await loadFixture(`${fixtures}scrape-ok.json`);
    const bodies: RunInput["body"][] = [
        {},
        { url: "example.com" },
        { url: "http://example.com" },
        { url: "ftp://example.com/file" },
        { url: URL_, engine: "google" },
        { url: URL_, zero_retention: true },
        { url: URL_, mode: "fast" },
        { url: URL_, formats: "markdown" },
        { url: URL_, formats: [] },
        { url: URL_, formats: ["pdf"] },
        { url: URL_, wait_for: "" },
        { url: URL_, wait_until: "networkidle" },
        { url: URL_, wait_ms: 0 },
        { url: URL_, wait_ms: 15_001 },
        { url: URL_, country: "US" },
        { url: URL_, country: "usa" },
        { url: URL_, session_id: "two words" },
        { url: URL_, method: "PUT" },
        { url: URL_, headers: ["accept: text/html"] },
    ];
    for (const body of bodies) {
        await assertRejects(
            () =>
                runEndpoint({ unit, input: { body }, mode: "replay", fixture }),
            Error,
            "INVALID_INPUT",
            JSON.stringify(body),
        );
    }
});

Deno.test(`${ID} schema gate: every documented parameter passes`, async () => {
    const unit = await testSealedUnit(ID);
    const fixture = await loadFixture(`${fixtures}scrape-ok.json`);
    const bodies: RunInput["body"][] = [
        {
            url: "https://example.com:443/a?b=c&d=%20#top",
            mode: "browser",
            formats: ["markdown", "html"],
            wait_for: "#price > span.value",
            wait_until: "network_idle",
            wait_ms: 15_000,
            country: "br",
            session_id: "cart-42",
            cookies: "currency=USD; theme=dark",
        },
        {
            url: URL_,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: '{"q":"coffee"}',
        },
    ];
    for (const body of bodies) {
        await assertInputAccepted({
            unit,
            input: { body },
            mode: "replay",
            fixture,
        });
    }
});

Deno.test({
    name: `${ID} live (gated on SEARCHAPI_API_KEY)`,
    ignore: liveSkip("searchapi"),
    fn: async () => {
        const result = await runEndpoint({
            unit: await testSealedUnit(ID),
            input: { body: { url: URL_, mode: "http" } },
            mode: "live",
        });
        assertEquals(
            result.isProviderError,
            false,
            JSON.stringify(result.output),
        );
        assertEquals(result.usage, {
            credits: { default: 1 },
            evidence: { CREDIT: 1 },
        });
        const output = result.output as {
            outputs: { markdown: string; html?: string };
        };
        assertEquals(output.outputs.markdown.length > 0, true);
        assertEquals(output.outputs.html, undefined);
    },
});
