/* ==========================================================================
   FolioPress — Real PDF Loader & High-DPI Renderer (powered by pdf.js)
   Uses locally bundled pdf.min.mjs + pdf.worker.min.mjs (works offline!).
   ========================================================================== */

let pdfjsLibPromise = null;

async function getPdfJs() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import('../vendor/pdfjs/pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL(
        '../vendor/pdfjs/pdf.worker.min.mjs',
        import.meta.url
      ).href;
      return lib;
    });
  }
  return pdfjsLibPromise;
}

/**
 * Load a PDF from a File, ArrayBuffer, or URL and render all pages to crisp JPEG data URLs.
 * @param {File|ArrayBuffer|string} source
 * @param {Object} options
 * @param {Function} options.onProgress ({ current, total, label })
 * @param {number} options.maxWidth target maximum page render width in px
 * @returns {Promise<{ title, pageCount, pages, aspectRatio, rawBuffer }>}
 */
export async function loadPdfDocument(source, { onProgress = () => {}, maxWidth = 1180 } = {}) {
  const pdfjs = await getPdfJs();
  let rawBuffer = null;
  let fallbackTitle = 'Uploaded Publication';
  let loadingTask;

  onProgress({ current: 0, total: 1, label: 'Opening PDF document...' });

  if (typeof source === 'string') {
    const resp = await fetch(source);
    if (!resp.ok) {
      throw new Error(`Unable to fetch PDF (${resp.status} ${resp.statusText})`);
    }
    rawBuffer = await resp.arrayBuffer();
    const parts = source.split('/');
    fallbackTitle = decodeURIComponent((parts[parts.length - 1] || 'document.pdf').split('?')[0])
      .replace(/\.pdf$/i, '')
      .replace(/[-_]+/g, ' ');
    loadingTask = pdfjs.getDocument({ data: rawBuffer.slice(0) });
  } else if (source instanceof File || source instanceof Blob) {
    rawBuffer = await source.arrayBuffer();
    if (source.name) {
      fallbackTitle = source.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim() || fallbackTitle;
    }
    loadingTask = pdfjs.getDocument({ data: rawBuffer.slice(0) });
  } else if (source instanceof ArrayBuffer) {
    rawBuffer = source;
    loadingTask = pdfjs.getDocument({ data: rawBuffer.slice(0) });
  } else {
    throw new Error('Unsupported PDF source.');
  }

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  // Extract metadata title if meaningful
  let docTitle = fallbackTitle;
  try {
    const meta = await pdf.getMetadata();
    const metaTitle = meta?.info?.Title?.trim();
    if (metaTitle && metaTitle.length > 1 && metaTitle.toLowerCase() !== 'untitled') {
      docTitle = metaTitle;
    }
  } catch {
    // Ignore metadata read errors
  }

  const pages = [];
  let aspectRatio = 0.75;

  for (let i = 1; i <= pageCount; i++) {
    onProgress({
      current: i - 1,
      total: pageCount,
      label: `Rendering page ${i} of ${pageCount}...`,
    });

    const page = await pdf.getPage(i);
    const baseViewport = page.getViewport({ scale: 1 });
    if (i === 1) {
      aspectRatio = baseViewport.width / baseViewport.height;
    }

    // Clamp crispness smartly so huge PDFs remain fast and memory-friendly
    const adaptiveMax = pageCount > 36 ? 900 : maxWidth;
    const scale = Math.min(2.2, Math.max(0.8, adaptiveMax / baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    const quality = pageCount > 30 ? 0.78 : 0.86;
    const src = canvas.toDataURL('image/jpeg', quality);

    // Lightweight thumbnail for ribbon & grid overview
    const thumbScale = 180 / canvas.width;
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.round(canvas.width * thumbScale);
    thumbCanvas.height = Math.round(canvas.height * thumbScale);
    const tCtx = thumbCanvas.getContext('2d');
    tCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const thumbSrc = thumbCanvas.toDataURL('image/jpeg', 0.72);

    pages.push({
      index: i - 1,
      number: i,
      label: String(i),
      width: canvas.width,
      height: canvas.height,
      src,
      thumbSrc,
      rotation: 0,
    });

    // Release temporary canvas buffers immediately
    canvas.width = 0;
    canvas.height = 0;
    thumbCanvas.width = 0;
    thumbCanvas.height = 0;
  }

  onProgress({ current: pageCount, total: pageCount, label: 'Finishing binding...' });

  return {
    title: docTitle,
    pageCount,
    pages,
    aspectRatio,
    rawBuffer,
  };
}

/**
 * Rotate a single rendered page data URL by +90 degrees clockwise and return updated src/thumb/dims.
 */
export function rotatePageDataUrl(page, deltaDeg = 90) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const normalized = ((deltaDeg % 360) + 360) % 360;
      const swap = normalized === 90 || normalized === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? img.naturalHeight : img.naturalWidth;
      canvas.height = swap ? img.naturalWidth : img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((normalized * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const src = canvas.toDataURL('image/jpeg', 0.88);

      const tScale = 180 / canvas.width;
      const tCanvas = document.createElement('canvas');
      tCanvas.width = Math.max(1, Math.round(canvas.width * tScale));
      tCanvas.height = Math.max(1, Math.round(canvas.height * tScale));
      tCanvas.getContext('2d').drawImage(canvas, 0, 0, tCanvas.width, tCanvas.height);
      const thumbSrc = tCanvas.toDataURL('image/jpeg', 0.72);

      resolve({
        ...page,
        width: canvas.width,
        height: canvas.height,
        src,
        thumbSrc,
        rotation: ((page.rotation || 0) + normalized) % 360,
      });
    };
    img.src = page.src;
  });
}
