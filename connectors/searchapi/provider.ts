import { defineProvider, presets, UsageModelKind } from "@shared/core";

/**
 * SearchApi (searchapi.io): real-time search engine results as JSON, and
 * web pages as Markdown or HTML. One
 * `GET https://www.searchapi.io/api/v1/search` for every engine, chosen by
 * the `engine` query parameter; each search endpoint here pins its engine
 * in `input.toRequest`, so callers never send it. Web pages come from
 * `POST https://www.searchapi.io/api/v1/scrape`. Auth is
 * `Authorization: Bearer <key>` (the vendor also accepts `api_key` in the
 * query string; the header keeps the key out of URLs).
 *
 * Rate card (https://www.searchapi.io/pricing, verified 2026-12-16): every
 * engine costs 1 search per request, from $4 per 1,000 on the smallest
 * plan to $1.80 per 1,000 on larger ones. Only successful requests are
 * billed: a non-2xx (bad key, invalid parameter, out of searches, engine
 * error) draws nothing. A 200 whose engine found nothing carries an
 * `error` string in place of the results and IS billed by the vendor, so
 * the flat PER_CALL here bills it too. Search responses carry no usage
 * meter, so there is no provider `consolidate`: the derived fold is the
 * bill. A scrape draws on the same searches and does report a meter; that
 * endpoint states its own usage.
 *
 * Vendor errors are `{error: "..."}`; `output.fromError` passes that text
 * through as the message.
 *
 * Some engines inline favicons and thumbnails as `data:image/...` text
 * (half of a Google News response, measured 2026-12-24). A caller cannot
 * use it and a model pays for every character, so `output.fromResponse`
 * takes it out of every response, scraped pages included.
 */
export default defineProvider({
    name: "searchapi",
    meta: {
        displayName: "SearchApi",
        summary: "Real-time Google, Bing, YouTube, Amazon and Instagram " +
            "results as JSON, and public web pages as Markdown.",
        description: "SearchApi returns live search engine results as " +
            "structured JSON. This connector covers Google (Search with " +
            "the AI Overview, AI Mode, News, Maps, Maps reviews, Local, " +
            "Shopping, Scholar, Trends and the Ads Transparency Center), " +
            "Bing, YouTube (search, video details and transcripts), " +
            "Amazon search and Instagram profiles. Every result is " +
            "fetched live at call time, with location targeting down to " +
            "a city or coordinates. `searchapi#scrape` reads the pages " +
            "behind the results: a public URL as Markdown or HTML, with " +
            "a real browser only when the page needs one. A search costs " +
            "one search; a scrape costs one, or five when a browser " +
            "answered; failed requests are free. New accounts get 100 " +
            "free searches at https://www.searchapi.io.",
        homepageUrl: "https://www.searchapi.io",
        docsUrl: "https://www.searchapi.io/docs/google",
        categories: ["web-search", "web-scraping"],
        notes: [
            "1 SearchApi search per successful search call; " +
            "`searchapi#scrape` states its own cost. A non-2xx response " +
            "is not billed; a 200 whose engine found nothing (an `error` " +
            "string instead of results) is billed by the vendor and here.",
            "Images the vendor inlines as `data:image/...` text (favicons, " +
            "thumbnails) are removed from every response; image URLs stay.",
        ],
    },
    auth: { inject: presets.auth.bearer() },
    request: { baseUrl: "https://www.searchapi.io/api/v1" },
    timeouts: { requestMs: 90_000, runMs: 90_000 },
    usage: {
        /** THE credit system (design D26): SearchApi meters in searches,
         *  1 per request on every engine. Scrapes draw on the same pool. */
        credits: { default: { label: "SearchApi searches" } },
        model: {
            kind: UsageModelKind.PER_CALL,
            label: "searches",
            consumes: { credit: "default", amount: 1 },
        },
    },
    output: {
        /** Every response minus its inline images. A field that is only an
         *  image goes, key included; an image inside a longer text (HTML,
         *  Markdown) leaves its address empty. The first pattern finds the
         *  addresses: a quoted one up to its closing quote, an SVG up to its
         *  last tag, any other while its data runs. The second asks for real
         *  data after the comma (16 characters of it, or the start of an
         *  SVG), so documentation that only shows the format,
         *  `data:image/png;base64,{data}`, stays as written. */
        fromResponse: ({ data }) =>
            JSON.parse(JSON.stringify(data.output), (_key, value) => {
                if (Array.isArray(value)) {
                    return value.filter((item) => item !== undefined);
                }
                if (typeof value !== "string" || !/data:image/i.test(value)) {
                    return value;
                }
                const text = value.replace(
                    /(["']|&quot;|&#x27;|&#39;)data:image(?:(?!\1)[^\\])*(?=\\*\1)|data:image[^\s,"'`()<>]*,\s*(?:(?:<|%3c)svg(?:(?!data:image\/svg)[^])*?(?:<|%3c)\/svg(?:>|%3e)|(?:[^\s"'`()<>\\&]|\\+(?:\/|u00[23][\da-f])|&#x[23][bdf];)*)/gi,
                    (address, quote = "") =>
                        /^[^,]*,\s*(?:(?:[a-z\d+\/]|%[\da-f]{2}|\\+(?:\/|u002[bf])|&#x2[bf];){16}|(?:<|&lt;|%3c|\\+u003c)(?:svg|[?!]|%3f|%21))/i
                                .test(address)
                            ? quote
                            : address,
                );
                return text === "" ? undefined : text;
            }),
        /** SearchApi error envelopes are `{error: "..."}`. */
        fromError: ({ data, utils }) => {
            const error = utils.json.optionalGet(data.output, "$.error");
            const message = utils.json.optionalGet(data.output, "$.message");
            const text = [error, message].find((v) =>
                typeof v === "string" && v !== ""
            );
            return {
                message: typeof text === "string" ? text : "SearchApi error",
                raw: data.output,
            };
        },
    },
});
