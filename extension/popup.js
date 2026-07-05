import init, { strip_metadata, blur_region } from "./pkg/privacy_scrubber.js";

const canvas = document.getElementById("image-canvas");
const ctx = canvas.getContext("2d");
const urlInput = document.getElementById("url-input");
const loadBtn = document.getElementById("load-btn");
const downloadBtn = document.getElementById("download-btn");
const copyBtn = document.getElementById("copy-btn");
const statusDiv = document.getElementById("status");

// --- EXTENSION STATE ---
let originalArrayBuffer = null; 
let currentImageObject = null; 
let isDrawing = false;
let startX, startY;
let currentMimeType = "image/png"; // Tracks real image format dynamically (image/jpeg, image/png)

async function loadWasm() {
  try {
    const wasmUrl = chrome.runtime.getURL("pkg/privacy_scrubber_bg.wasm");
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
    
    // CAPTURE REAL MIME TYPE: e.g. "image/jpeg" or "image/png"
    currentMimeType = blob.type; 
    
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
    currentImageObject = img; 
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

// Helper tool to extract clean extension names from MIME strings
function getFileExtension(mimeType) {
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "jpg";
  return "png";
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

  ctx.drawImage(currentImageObject, 0, 0);

  ctx.strokeStyle = "#f5c2e7"; 
  ctx.lineWidth = Math.max(2, Math.floor(canvas.width / 300)); 
  ctx.setLineDash([canvas.width / 100, canvas.width / 150]);   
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
    if (currentImageObject) ctx.drawImage(currentImageObject, 0, 0);
    return;
  } 

  try {
    statusDiv.textContent = "Wasm computing region blur...";
    const uint8Array = new Uint8Array(originalArrayBuffer);
    
    const baseRadius = 15.0;
    const dynamicRadius = Math.max(baseRadius, (canvas.width / 400) * baseRadius);

    const blurredBytes = blur_region(uint8Array, x, y, width, height, dynamicRadius);
    
    originalArrayBuffer = blurredBytes.buffer; 
    renderBytesToCanvas(blurredBytes);
    statusDiv.textContent = "Area blurred successfully.";
  } catch (err) {
    statusDiv.textContent = `Blur failure: ${err}`;
  }
});

downloadBtn.addEventListener("click", () => {
  if (!originalArrayBuffer) return;
  
  // DYNAMIC COMPILATION: Uses real MIME type and proper extension mapping
  const ext = getFileExtension(currentMimeType);
  const blob = new Blob([originalArrayBuffer], { type: currentMimeType });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement("a");
  a.href = url;
  a.download = `scrubbed_image.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
});

copyBtn.addEventListener("click", async () => {
  if (!originalArrayBuffer) return;
  try {
    statusDiv.textContent = "Copying image data...";
    
    // Try to write the raw native format buffer directly to clipboard
    const blob = new Blob([originalArrayBuffer], { type: currentMimeType });
    await navigator.clipboard.write([
      new ClipboardItem({ [blob.type]: blob })
    ]);
    
    statusDiv.textContent = "Image copied to clipboard! Ready to paste.";
  } catch (err) {
    // FALLBACK SAFETY: If OS rejects raw JPEG clipboard writes, force fall back to PNG presentation format
    try {
      statusDiv.textContent = "Format rejected by OS. Converting to PNG payload...";
      canvas.toBlob(async (pngBlob) => {
        await navigator.clipboard.write([
          new ClipboardItem({ ["image/png"]: pngBlob })
        ]);
        statusDiv.textContent = "Image copied to clipboard (as PNG)!";
      }, "image/png");
    } catch (fallbackErr) {
      statusDiv.textContent = `Copy failed: ${fallbackErr}`;
      console.error(err);
    }
  }
});

loadWasm();
