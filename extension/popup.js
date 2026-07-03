import init, { strip_metadata, blur_region } from "./pkg/privacy_scrubber.js";

const canvas = document.getElementById("image-canvas");
const ctx = canvas.getContext("2d");
const urlInput = document.getElementById("url-input");
const loadBtn = document.getElementById("load-btn");
const downloadBtn = document.getElementById("download-btn");
const copyBtn = document.getElementById("copy-btn");
const statusDiv = document.getElementById("status");

let originalArrayBuffer = null; 
let currentImageObject = null; // Caches active image layout for real-time box redraws
let isDrawing = false;
let startX, startY;

async function loadWasm() {
  try {
    const wasmUrl = chrome.runtime.getURL("pkg/privacy_scrubber_bg.wasm");
    // Pass the absolute path inside the mandatory runtime configuration block
    await init({ module_or_path: wasmUrl });
    
    statusDiv.textContent = "Wasm ready. Paste an image URL or use context menu.";
    checkPendingImage();
  } catch (err) {
    statusDiv.textContent = "Failed to load Wasm core engine.";
    console.error(err);
  }
}

function checkPendingImage() {
  chrome.storage.local.get(["pendingImageUrl"], async (data) => {
    if (data.pendingImageUrl) {
      statusDiv.textContent = "Fetching context image...";
      urlInput.value = data.pendingImageUrl;
      await fetchAndProcessImage(data.pendingImageUrl);
      chrome.storage.local.remove(["pendingImageUrl"]);
    }
  });
}

async function fetchAndProcessImage(url) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const arrayBuffer = await blob.arrayBuffer();
    
    processMetadataRemoval(arrayBuffer);
  } catch (err) {
    statusDiv.textContent = "Error importing URL. CORS restrictions or invalid path.";
    console.error(err);
  }
}

function processMetadataRemoval(buffer) {
  try {
    const uint8Array = new Uint8Array(buffer);
    const scrubbedBytes = strip_metadata(uint8Array);
    
    originalArrayBuffer = scrubbedBytes.buffer; 
    renderBytesToCanvas(scrubbedBytes);
    
    statusDiv.textContent = "Metadata stripped! Drag structural boxes on canvas to blur areas.";
    downloadBtn.disabled = false;
    copyBtn.disabled = false; 
  } catch (err) {
    statusDiv.textContent = `Scrub processing failed: ${err}`;
  }
}

function renderBytesToCanvas(bytes) {
  const blob = new Blob([bytes]);
  const url = URL.createObjectURL(blob);
  const img = new Image();
  
  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);
    currentImageObject = img; // Cache reference for live outline tracing updates
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

// --- UI EVENT BINDINGS ---

loadBtn.addEventListener("click", async () => {
  const url = urlInput.value.trim();
  if (!url) return;
  statusDiv.textContent = "Fetching image...";
  await fetchAndProcessImage(url);
});

canvas.addEventListener("mousedown", (e) => {
  if (!originalArrayBuffer) return;
  const rect = canvas.getBoundingClientRect();
  startX = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
  startY = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));
  isDrawing = true;
});

canvas.addEventListener("mousemove", (e) => {
  if (!isDrawing || !currentImageObject) return;

  const rect = canvas.getBoundingClientRect();
  const currentX = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
  const currentY = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));

  // Clear previous box artifacts by drawing clean cached frame
  ctx.drawImage(currentImageObject, 0, 0);

  // Draw updated selection boundaries
  ctx.strokeStyle = "#f5c2e7"; 
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);    
  ctx.strokeRect(startX, startY, currentX - startX, currentY - startY);
});

canvas.addEventListener("mouseup", (e) => {
  if (!isDrawing) return;
  isDrawing = false;

  const rect = canvas.getBoundingClientRect();
  const endX = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
  const endY = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));

  const x = Math.max(0, Math.min(startX, endX));
  const y = Math.max(0, Math.min(startY, endY));
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);

  if (width < 5 || height < 5) {
    // If user clicked without moving enough, clear the draft line selection
    if (currentImageObject) ctx.drawImage(currentImageObject, 0, 0);
    return;
  } 

  try {
    statusDiv.textContent = "Wasm computing region blur...";
    const uint8Array = new Uint8Array(originalArrayBuffer);
    const blurredBytes = blur_region(uint8Array, x, y, width, height, 15.0);
    
    originalArrayBuffer = blurredBytes.buffer; 
    renderBytesToCanvas(blurredBytes);
    statusDiv.textContent = "Area blurred successfully.";
  } catch (err) {
    statusDiv.textContent = `Blur failure: ${err}`;
  }
});

downloadBtn.addEventListener("click", () => {
  if (!originalArrayBuffer) return;
  const blob = new Blob([originalArrayBuffer], { type: "image/png" });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement("a");
  a.href = url;
  a.download = "scrubbed_image.png";
  a.click();
  URL.revokeObjectURL(url);
});

copyBtn.addEventListener("click", async () => {
  if (!originalArrayBuffer) return;
  try {
    statusDiv.textContent = "Copying image data...";
    const blob = new Blob([originalArrayBuffer], { type: "image/png" });
    
    await navigator.clipboard.write([
      new ClipboardItem({ [blob.type]: blob })
    ]);
    
    statusDiv.textContent = "Image copied to clipboard! Ready to paste.";
  } catch (err) {
    statusDiv.textContent = `Copy failed: ${err}`;
    console.error(err);
  }
});

loadWasm();
