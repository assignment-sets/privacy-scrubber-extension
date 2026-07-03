use wasm_bindgen::prelude::*;
use std::io::Cursor;
use image::{DynamicImage, ImageFormat};

#[wasm_bindgen]
pub fn strip_metadata(raw_img: &[u8]) -> Result<Vec<u8>, JsValue> {
    // 1. Automatically detect format (PNG/JPEG/etc.)
    let format = image::guess_format(raw_img)
        .map_err(|e| JsValue::from_str(&format!("Failed to guess image format: {}", e)))?;

    // 2. Decode the image. This loads raw pixels and drops any extraneous EXIF/GPS chunks.
    let img = image::load_from_memory_with_format(raw_img, format)
        .map_err(|e| JsValue::from_str(&format!("Failed to parse image bytes: {}", e)))?;

    // 3. Write it back out using the same format into an in-memory byte vector
    let mut output = Cursor::new(Vec::new());
    img.write_to(&mut output, format)
        .map_err(|e| JsValue::from_str(&format!("Failed to serialize clean image: {}", e)))?;

    Ok(output.into_inner())
}

#[wasm_bindgen]
pub fn blur_region(
    raw_img: &[u8],
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    blur_radius: f32,
) -> Result<Vec<u8>, JsValue> {
    let format = image::guess_format(raw_img)
        .map_err(|e| JsValue::from_str(&format!("Failed to guess image format: {}", e)))?;

    let mut img = image::load_from_memory_with_format(raw_img, format)
        .map_err(|e| JsValue::from_str(&format!("Failed to parse image bytes: {}", e)))?;

    // Safety bounds check to prevent Rust thread panics if UI sends wonky coordinates
    if x + width > img.width() || y + height > img.height() {
        return Err(JsValue::from_str("Blur coordinates are out of image boundaries."));
    }

    // 1. Copy the defined bounding box out of the original image
    let sub_img = img.crop_imm(x, y, width, height);

    // 2. Run high-performance Gaussian blur on that sub-region slice
    let blurred_sub = image::imageops::blur(&sub_img, blur_radius);

    // 3. Paste the blurred sub-region directly back onto the original frame coordinates
    image::imageops::overlay(&mut img, &blurred_sub, x as i64, y as i64);

    // 4. Flatten the image back into bytes
    let mut output = Cursor::new(Vec::new());
    img.write_to(&mut output, format)
        .map_err(|e| JsValue::from_str(&format!("Failed to serialize blurred image: {}", e)))?;

    Ok(output.into_inner())
}
