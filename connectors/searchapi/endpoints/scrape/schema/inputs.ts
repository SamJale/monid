import { z } from "zod";

/**
 * `POST /scrape` request body. Optionality mirrors
 * https://www.searchapi.io/docs/scrape-api (D25); the two defaults live at
 * the binding in endpoint.ts. Left out: `zero_retention`, which the vendor
 * accepts on Enterprise accounts only.
 */
export const zScrapeBody = z.object({
    url: z.url().regex(/^https:\/\//).max(8192).describe(
        "The page to read, as a full https:// address on port 80 or 443, with no user name or password in it. Redirects are followed.",
    ),
    mode: z.enum(["auto", "http", "browser"]).describe(
        "auto loads the page without JavaScript and steps up to a browser when it is blocked or needs JavaScript; http never opens a browser; browser always does.",
    ).optional(),
    formats: z.array(z.enum(["html", "markdown"])).min(1).max(2).describe(
        "What to return, each once: markdown (pages up to 5 MB), html or both. The HTML of a page is usually many times longer than its Markdown.",
    ).optional(),
    wait_for: z.string().min(1).max(1000).describe(
        "CSS selector to wait for before the page is read. With no match in time the page comes back as it is, with `scrape_metadata.is_wait_complete` false.",
    ).optional(),
    wait_until: z.enum(["load", "domcontentloaded", "network_idle"]).describe(
        "When the page counts as loaded: load (the vendor default), domcontentloaded, or network_idle once it stops loading data.",
    ).optional(),
    wait_ms: z.number().int().min(1).max(15_000).describe(
        "Milliseconds to wait before the page is read, after `wait_until` and `wait_for`.",
    ).optional(),
    country: z.string().regex(/^[a-z]{2}$/).describe(
        "Two-letter lowercase code of the country the request is sent from, e.g. us. Usually the country of the site's domain unless set.",
    ).optional(),
    session_id: z.string().regex(/^\S+$/).max(255).describe(
        "Requests with the same value are sent from one IP address for up to 10 minutes, and keep the country of the first one.",
    ).optional(),
    method: z.enum(["GET", "POST"]).describe(
        "HTTP method sent to the page, GET unless set.",
    ).optional(),
    body: z.string().describe(
        "Request body sent to the page, up to 1 MB. Only with `method` POST; set its Content-Type in `headers`.",
    ).optional(),
    headers: z.record(z.string(), z.string()).describe(
        "Up to 100 request headers sent to the page. User-Agent and Accept-Encoding cannot be set.",
    ).optional(),
    cookies: z.string().describe(
        'Cookies sent to the page, e.g. "currency=USD; theme=dark". Headers and cookies together hold up to 64 KB.',
    ).optional(),
}).strict();
