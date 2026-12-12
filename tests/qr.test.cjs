// Run with Playwright and its Chromium available: node --test tests/qr.test.cjs
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { before, after, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openGenerator(t) {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.goto(pathToFileURL("index.html").href);
    assert.equal(await page.evaluate(() => typeof QRCodeStyling), "function");
    return page;
}

test("Unicode characters sharing the same low byte produce different QR codes", async (t) => {
    const page = await openGenerator(t);
    async function png(text) {
        await page.fill("#qr-data", text);
        await page.click("#generate-btn");
        const received = page.waitForEvent("download");
        await page.click("#download-btn");
        const file = await received;
        return readFile(await file.path());
    }

    // Both 'a' and 'š' used to become the byte 0x61.
    const first = await png("a");
    const second = await png("š");
    assert.ok(!first.equals(second));
});

test("the QR respects the limits for UTF-8, alphanumeric and numeric input", async (t) => {
    const page = await openGenerator(t);
    const input = page.locator("#qr-data");
    const png = page.locator("#download-btn");
    for (const text of ["🌍".repeat(415) + "abc", "A".repeat(2420), "1".repeat(3993)]) {
        await input.fill(text);
        await input.press("Enter");
        await page.locator("#download-btn:enabled").waitFor();

        await input.fill(text + "1");
        await page.locator("#generate-btn").click();
        assert.ok(await png.isDisabled());
        assert.ok(await page.locator("#download-svg-btn").isDisabled());
        assert.equal(await input.getAttribute("aria-invalid"), "true");
        assert.equal(await page.evaluate(() => document.activeElement.id), "qr-data");
    }
});

test("editing a generated code invalidates its preview and both exports", async (t) => {
    const page = await openGenerator(t);
    await page.fill("#qr-data", "first");
    await page.click("#generate-btn");
    await page.locator("#qrcode svg").waitFor();
    await page.fill("#qr-data", "second");
    assert.ok(await page.locator("#empty-state").isVisible());
    assert.ok(await page.locator("#download-btn").isDisabled());
    assert.ok(await page.locator("#download-svg-btn").isDisabled());
    assert.equal(await page.locator("#status-message").textContent(), "");
});

test("logos with no drawable area are rejected before export", async (t) => {
    const page = await openGenerator(t);
    await page.fill("#qr-data", "retry");
    const logo = page.locator("#logo-upload");
    for (const [width, height] of [[0, 100], [80, 0]]) {
        await logo.setInputFiles({
            name: "empty.svg",
            mimeType: "image/svg+xml",
            buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`),
        });
        await page.click("#generate-btn");
        await page.locator("#generate-btn:enabled").waitFor();
        assert.equal(await logo.getAttribute("aria-invalid"), "true");
        assert.equal(await page.evaluate(() => document.activeElement.id), "logo-upload");
        assert.ok(await page.locator("#download-btn").isDisabled());
        assert.ok(await page.locator("#download-svg-btn").isDisabled());
    }
});

test("a logo can be removed without clearing the QR content or leaving stale downloads", async (t) => {
    const page = await openGenerator(t);
    await page.fill("#qr-data", "saved draft");
    await page.selectOption("#dot-style", "rounded");
    await page.setInputFiles("#logo-upload", "qrcode.png");
    await page.press("#generate-btn", "Enter");
    await page.locator("#qrcode svg image").waitFor();

    await page.locator("#logo-upload").focus();
    await page.keyboard.press("Tab");
    const remove = page.getByRole("button", { name: "Remove logo" });
    assert.ok(await remove.isVisible());
    assert.ok(await remove.evaluate((button) => document.activeElement === button));
    await page.keyboard.press("Space");
    assert.equal(await page.inputValue("#logo-upload"), "");
    assert.equal(await page.evaluate(() => document.activeElement.id), "logo-upload");
    assert.ok(await remove.isHidden());
    assert.ok(await page.locator("#download-btn").isDisabled());
    assert.ok(await page.locator("#download-svg-btn").isDisabled());
    assert.equal(await page.inputValue("#qr-data"), "saved draft");
    assert.equal(await page.inputValue("#dot-style"), "rounded");
    await page.press("#generate-btn", "Enter");
    await page.locator("#download-btn:enabled").waitFor();
    assert.equal(await page.locator("#qrcode svg image").count(), 0);
});

test("invisible dots and corners are identified and recoverable", async (t) => {
    const page = await openGenerator(t);
    await page.fill("#qr-data", "display");
    for (const id of ["dot-color", "corner-color"]) {
        await page.fill("#" + id, "#ffffff");
        await page.press("#qr-data", "Enter");
        await page.locator("#generate-btn:enabled").waitFor();
        assert.ok(await page.locator("#download-btn").isDisabled());
        assert.ok(await page.locator("#download-svg-btn").isDisabled());
        assert.equal(await page.evaluate(() => document.activeElement.id), id);
        assert.equal(await page.getAttribute("#" + id, "aria-invalid"), "true");
        assert.ok(await page.locator("#form-error").isVisible());
        await page.fill("#" + id, "#112244");
        assert.ok(await page.locator("#form-error").isHidden());
        await page.press("#qr-data", "Enter");
        await page.locator("#download-btn:enabled").waitFor();
    }
});

test("keyboard users can retry a failed PNG and then reach SVG", async (t) => {
    const page = await openGenerator(t);
    await page.fill("#qr-data", "retry");
    await page.setInputFiles("#logo-upload", "qrcode.png");
    await page.press("#generate-btn", "Space");
    await page.locator("#download-btn:enabled").waitFor();
    const focus = () => page.evaluate(() => document.activeElement.id);
    assert.equal(await focus(), "download-btn");

    await page.evaluate(() => {
        const original = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (callback) {
            HTMLCanvasElement.prototype.toBlob = original;
            callback(null);
        };
    });
    const downloads = [];
    page.on("download", (file) => downloads.push(file.suggestedFilename()));
    await page.keyboard.press("Enter");
    await page.locator("#form-error").waitFor();
    assert.deepEqual(downloads, []);
    assert.equal(await focus(), "download-btn");

    for (const format of ["png", "svg"]) {
        const received = page.waitForEvent("download");
        await page.keyboard.press("Enter");
        const file = await received;
        assert.equal(file.suggestedFilename(), `qrcode.${format}`);
        assert.equal(await file.failure(), null);
        assert.ok(await page.locator("#form-error").isHidden());
        if (format === "png") await page.keyboard.press("Tab");
    }
});
