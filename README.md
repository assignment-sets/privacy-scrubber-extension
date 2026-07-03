# Privacy Scrubber Extension

Chrome extension for locally stripping image metadata and blurring selected regions.

## Features

- Strips EXIF and other embedded metadata from images.
- Blurs a manually selected region in the image.
- Uses Rust + WebAssembly for the image processing core.
- Provides a popup UI and a right-click context menu entry.

## Project Structure

```text
privacy-scrubber-extension/
├── extension/
│   ├── manifest.json
│   ├── popup.html
│   ├── popup.js
│   ├── background.js
│   └── pkg/
│       ├── privacy_scrubber.js
│       └── privacy_scrubber_bg.wasm
├── src/
│   ├── Cargo.toml
│   └── src/
│       └── lib.rs
├── package.json
└── README.md
```

## Setup

1. Install dependencies.

```bash
pnpm install
```

2. Build the Rust/WebAssembly package.

```bash
pnpm run build:wasm
```

This runs `wasm-pack build ./src --target web --out-dir ../extension/pkg`.

3. Load the `extension/` folder as an unpacked Chrome extension.

## Notes

- The Rust crate lives in `src/` and compiles to `extension/pkg/`.
- The extension manifest uses Manifest V3.
- The current build expects `wasm-pack` to be installed.
