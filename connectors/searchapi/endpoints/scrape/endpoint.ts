import { defineEndpoint, Unit, UsageModelKind } from "@shared/core";
import { zScrapeBody } from "./schema/inputs.ts";

/**
 * `POST /scrape`: one public page as Markdown, HTML or both.
 *
 * BILLING: a scrape draws 1 search, or 5 when a browser answered. In auto
 * mode the vendor decides that while it loads the page, so the input cannot
 * tell: the estimate holds 5 unless `mode` is http, and the settle reads
 * the meter in the response, `scrape_metadata.credits`. The meter is the
 * EVIDENCE and not only the claim, because it can be 0 (the site itself
 * answered 5xx) and a zero claim falls back to the derived fold.
 *
 * ACCESS: SearchApi turns this API on per account. A key without it gets
 * 403 `not_enabled`, while the 16 search endpoints work.
 */
export default defineEndpoint({
    meta: {
        displayName: "Web Page Scraper",
        summary: "Read a public web page as clean Markdown or HTML, with a " +
            "real browser only when the page needs one.",
        description:
            "Give it one URL and get the page back as Markdown, HTML or " +
            "both, loaded live. In auto mode, the default, the page is " +
            "first loaded without JavaScript, which is fast and costs one " +
            "search; when the page is blocked or needs JavaScript, the " +
            "same call moves on to a real browser. Set `mode` to choose " +
            "yourself, `wait_for` to wait for an element, `country` to " +
            "see the page from another country, and `headers`, `cookies` " +
            "or `method` to send your own request. Use it to read the " +
            "pages a search returned. For Google, Bing, Amazon, YouTube " +
            "and Instagram use the other `searchapi` endpoints, which " +
            "return those results as fields.",
        docsUrl: "https://www.searchapi.io/docs/scrape-api",
        categories: ["web-scraping", "web-extraction"],
        notes: [
            "Costs 1 search, or 5 when a browser answered. A page whose " +
            "site answered 5xx and a scrape that failed cost nothing.",
            "Check `target.status`: the call answers 200 even when the " +
            "site itself answered 404 or 500.",
            "Returns Markdown unless `formats` asks for html.",
            "Reads pages and other text. The URL of a PDF or an image " +
            "fails, at no cost.",
            "If the content you expect is missing in auto mode, set " +
            "`mode` to browser, or `wait_for` to an element of it.",
            "`wait_for`, `wait_until` and `wait_ms` load the page in a " +
            "browser and are rejected with `mode` http.",
            "`mode` browser takes no `method` POST, `body` or `headers`. " +
            "In auto mode a request with those or with `cookies` is not " +
            "loaded again in a browser.",
            "A page can take up to 85 seconds.",
        ],
    },
    request: { method: "POST", path: "/scrape" },
    input: {
        schema: {
            /** `mode` is the vendor's own default, stated because the
             *  estimate reads it. `formats` is not: the vendor returns
             *  html, which is far longer than an agent needs. */
            body: zScrapeBody.extend({
                mode: zScrapeBody.shape.mode.unwrap().default("auto"),
                formats: zScrapeBody.shape.formats.unwrap().default([
                    "markdown",
                ]),
            }),
        },
    },
    usage: {
        model: {
            kind: UsageModelKind.PER_UNIT,
            unit: Unit.CREDIT,
            label: "searches",
            description: "searches the scrape drew: 1, or 5 when a browser " +
                "answered",
            consumes: { credit: "default", amount: 1 },
        },
        estimate: ({ data }) => ({
            counts: { CREDIT: data.input.body.mode === "http" ? 1 : 5 },
        }),
        evidence: ({ data, utils }) => ({
            counts: {
                CREDIT: utils.json.num(
                    data.output,
                    "$.scrape_metadata.credits",
                ),
            },
        }),
        /** The same meter as the claim, taken out of the payload: it is a
         *  receipt, not data. `scrape_metadata.mode` still says which way
         *  the page was loaded. */
        consolidate: ({ data, utils }) => {
            const { value, rest } = utils.json.pluck(
                data.output,
                "$.scrape_metadata.credits",
            );
            return {
                credits: {
                    ...(typeof value === "number" ? { default: value } : {}),
                },
                output: rest,
            };
        },
    },
});
