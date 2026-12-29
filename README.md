# FolioPress — Free & Customizable PDF Flipbook Maker

A free, ad-free, watermark-free, client-side **PDF Flipbook Maker** that transforms static PDF documents into interactive digital magazines, catalogs, brochures, restaurant menus, reports, and e-books with realistic page-turning effects.

## Problem Statement Addressed

- **Static PDFs feel flat** -> Converts ordinary PDFs directly in the browser using locally bundled `pdf.js` (`vendor/pdfjs/`) into interactive flipbooks.
- **Paywalls, ads & watermarks** -> 100% free, zero ads, zero forced watermarks, zero sign-up required.
- **Limited customization** -> 5 page-flip animations (*Realistic Curl*, *Hardcover Book*, *Smooth Slide*, *Soft Fade*, *Accordion Fold*), 6 curated reading desk themes, custom colors/gradients/backgrounds, accent color picker, spread mode (`Auto` / `Spread` / `Single`), LTR & RTL reading direction, solo front/back cover toggle, dynamic paper stack thickness, spine crease depth, corner radius, paper texture, and optional Web Audio page-turn sound.
- **Restricted downloading, sharing & embedding** ->
  - **Standalone HTML Download**: Exports a single, self-contained `.html` interactive flipbook file with all pages, chosen theme, animation, and controls embedded (opens offline anywhere or hosts free on GitHub Pages / Netlify / WordPress).
  - **PDF Download**: Downloads original uploaded PDF or builds a clean binary PDF 1.4 directly from rendered/rotated pages.
  - **Shareable Links**: Encodes publication customization into URL fragments (`#cfg=...`) and supports loading remote PDF URLs (`?pdf=...`).
  - **Embed Code Generator**: Generates responsive or fixed-dimension `<iframe>` snippets ready for any website.
  - **Local Device Persistence**: Saves recent PDF projects privately in the browser via IndexedDB.

## Run Locally

No build step required! Serve the directory over HTTP (required for ES modules & `pdf.js` web worker):

```bash
cd pdf-flipbook-maker
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Keyboard Shortcuts

- `Left` / `Right` arrows: Turn pages
- `Home` / `End`: Jump to first / last page
- `+` / `-` / `0`: Zoom in, zoom out, reset zoom (also `Ctrl`/`Cmd` + scroll or double-click)
- `Esc`: Close open modals



To run in local VS code : 
py -m http.server 4173

paste on CHROME :
http://localhost:4173
  