import { assertEquals } from "@std/assert";
import type { Json } from "@shared/core";
import { runEndpoint, testBundle, testSealedUnit } from "@shared/testing";

/**
 * The provider's `output.fromResponse`: no inline image reaches the caller.
 * One hook serves every endpoint, so its cases live here once. The google
 * search, news and local tests check it on recorded responses.
 */

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg+/A==";

/** What a run hands over when the vendor answers with this body. */
const outputFor = async (body: Json): Promise<Json> => {
    const result = await runEndpoint({
        unit: await testSealedUnit("searchapi#google/search"),
        input: { queryParams: { q: "coffee" } },
        mode: "replay",
        fixture: {
            name: "inline",
            description: "a 200 with the body of one case",
            calls: [{
                req: {
                    method: "GET",
                    url: "{{request.url}}?q=coffee&engine=google",
                },
                res: { status: 200, body },
            }],
        },
    });
    return result.output;
};

Deno.test("searchapi: every endpoint resolves to the provider's image removal", async () => {
    const { endpoints } = await testBundle();
    const docs = Object.values(endpoints).filter((doc) =>
        doc.id.startsWith("searchapi#")
    );
    const hooks = new Set(docs.map((doc) => doc.output.fromResponse?.$fn.key));
    assertEquals(hooks.size, 1);
    assertEquals(hooks.has(undefined), false);
});

Deno.test("searchapi: a field or list item that is only an image goes away", async () => {
    assertEquals(
        await outputFor({
            title: "Coffee",
            favicon: PNG,
            thumbnail: PNG.replace("data:image/png", "DATA:IMAGE/PNG"),
            icon: "data:image/svg+xml,%3Csvg viewBox='0 0 1 1'%3E%3C/svg%3E",
            images: [PNG, "https://example.com/a.png", PNG],
            rows: [{ position: 1, image: PNG }, { position: 2, image: null }],
        }),
        {
            title: "Coffee",
            images: ["https://example.com/a.png"],
            rows: [{ position: 1 }, { position: 2, image: null }],
        },
    );
});

Deno.test("searchapi: an image inside a longer text leaves its address empty", async () => {
    const svg = (quote: string) =>
        `data:image/svg+xml;utf8,<svg xmlns=${quote}http://www.w3.org/2000/svg` +
        `${quote}><image href=${quote}${PNG}${quote}/></svg>`;
    const cases: Record<string, [string, string]> = {
        html: [
            `<img src="${PNG}" alt="Logo"><p>Menu</p>`,
            `<img src="" alt="Logo"><p>Menu</p>`,
        ],
        htmlEscapedSlash: [
            `<img src="${PNG.replaceAll("/", "&#x2F;")}">`,
            `<img src="">`,
        ],
        base64OnTwoLines: [
            `<img src="${PNG}\n    iVBORw0K">`,
            `<img src="">`,
        ],
        spaceAfterTheComma: [
            `![Logo](${PNG.replace(",", ", ")}) Menu`,
            `![Logo]() Menu`,
        ],
        svgInSingleQuotes: [
            `<img src='${svg('"')}' alt='Logo'>`,
            `<img src='' alt='Logo'>`,
        ],
        svgInEscapedQuotes: [
            `<i style="background:url(&quot;${svg("&#x27;")}&quot;)">x</i>`,
            `<i style="background:url(&quot;&quot;)">x</i>`,
        ],
        svgInCssWithoutQuotes: [
            `.a{background:url(${svg("'")})}.b{color:red}`,
            `.a{background:url()}.b{color:red}`,
        ],
        jsonInAScript: [
            `{"logo":"${PNG.replaceAll("/", "\\/")}","id":7}`,
            `{"logo":"","id":7}`,
        ],
        jsonWithUnicodeEscapes: [
            `{"logo":"${PNG.replaceAll("/", "\\u002F")}","id":7}`,
            `{"logo":"","id":7}`,
        ],
    };
    const pick = (i: 0 | 1) =>
        Object.fromEntries(
            Object.entries(cases).map(([name, pair]) => [name, pair[i]]),
        );
    assertEquals(await outputFor(pick(0)), pick(1));
});

Deno.test("searchapi: everything that is not an inline image stays", async () => {
    const kept = {
        link: "https://example.com/logo.png",
        prose: "Send data:image/png, data:image/jpeg or data:image/webp.",
        python: 'f"data:image/jpeg;base64,{base64_image}"',
        script: "`data:image/png;base64,${file.toString('base64')}`",
        placeholder: '"data:image/png;base64,<BASE64_ENCODED_IMAGE>"',
        otherData: "data:text/plain;base64,aGVsbG8gd29ybGQsIGhlbGxv",
        empty: "",
        nothing: null,
        zero: 0,
        no: false,
        list: ["", null, 0, false, []],
    };
    assertEquals(await outputFor(kept), kept);
});
