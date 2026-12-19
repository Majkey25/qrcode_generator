# QR Maker

[Create a QR code](https://majkey25.github.io/qrcode_generator/) · [Privacy and terms](privacy.html)

Enter text or a URL, choose the colors and shapes, and optionally add a logo. Generate the preview and scan it with a second device before sharing. A large logo or weak contrast can make a code hard to read.

| Export | When to use it |
| --- | --- |
| PNG | A finished image for a message or document |
| SVG | Artwork you need to resize for print |

## When an export is ready

```mermaid
stateDiagram-v2
    [*] --> Editing
    Editing --> Preview : Generate valid code
    Preview --> Editing : Change text, style or logo
    Preview --> Preview : Download PNG or SVG
```

Changing a setting invalidates both downloads. Generate again to see the new code. If a long message fails, try shortening it. The capacity check in [script.js](script.js) distinguishes numeric, alphanumeric and UTF-8 data, so two strings of the same length can take different amounts of space.

## Run locally

Open [index.html](index.html) with network access to load `qr-code-styling` from jsDelivr. If the preview never appears, check that the library loaded. Run `node --test tests/qr.test.cjs` with Playwright and Chromium available to exercise Unicode, logo validation and export behavior.

## Contributing

Anyone can contribute. See [Contributing](CONTRIBUTING.md) for the fork-and-PR process and how to check your change.

## License

Original project code and documentation are available under the [MIT License](LICENSE). Third-party materials retain their own licenses.
