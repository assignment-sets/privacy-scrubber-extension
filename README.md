# Local Privacy Scrubber (Wasm + Rust)

A privacy-focused Manifest V3 Chrome Extension that cleans sensitive metadata (EXIF, GPS, camera specs) from images and allows manual canvas-based region blurring. All processing happens entirely client-side using a high-performance compiled WebAssembly core—no data ever leaves your machine.

## Features
* **Zero-Server Architecture:** 100% local processing via compiled Rust. Zero data leakage.
* **Instant EXIF Purge:** Wipes GPS coords, device profiles, creation dates, and manufacturer tags automatically upon ingestion.
* **Dynamic Bounding Box Blur:** Drag-and-drop a selection rectangle over faces, IDs, or license plates to execute a local Gaussian blur.
* **Optimized Workflows:** One-click data download or instant system clipboard copy (`Ctrl+V` ready for Discord, Slack, etc.).
* **Context Menu Integration:** Right-click any image on the web to pull it directly into the scrubber.

## Tech Stack
* **Core Logic:** Rust (`image` crate for low-level pixel processing, `wasm-bindgen` for the JS layout bridge)
* **Wasm Builder:** `wasm-pack`
* **Extension Runtime:** Chrome Extensions Manifest V3 (Vanilla JS Module, HTML5 Canvas)
* **Package Manager:** `pnpm`

## Directory Layout
* `/src` - Core Rust source code and `Cargo.toml` dependency mapping.
* `/extension` - Unpacked Chrome extension container including manifest configurations, Wasm binaries, and UI event loops.

## Local Build & Installation

### Prerequisite
Ensure you have the Rust toolchain, Node/pnpm, and `wasm-pack` installed on your machine.

### 1. Compile the WebAssembly Module
From the workspace root directory, run:
```bash
pnpm run build:wasm
