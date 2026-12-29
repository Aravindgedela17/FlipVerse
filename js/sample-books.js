/* ==========================================================================
   FolioPress — Curated Instant Sample Publications
   Rendered onto crisp high-DPI canvases so they share the exact same
   unified export/zoom/flip pipeline as uploaded PDFs (zero placeholders!).
   ========================================================================== */

const PAGE_W = 864;
const PAGE_H = 1152;

const imageCache = new Map();

function loadImg(src) {
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

function drawCoverImage(ctx, img, x, y, w, h, focusY = 0.5) {
  if (!img) return;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineHeight;
  }
  return cy;
}

function drawHairline(ctx, x1, y1, x2, y2, color = 'rgba(28,27,25,0.18)', width = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawFolioFooter(ctx, leftText, rightText, color = '#7C756A') {
  ctx.save();
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(leftText, 64, PAGE_H - 46);
  ctx.textAlign = 'right';
  ctx.fillText(rightText, PAGE_W - 64, PAGE_H - 46);
  ctx.restore();
}

function renderPageCanvas(drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d', { alpha: false });
  drawFn(ctx);
  const src = canvas.toDataURL('image/jpeg', 0.87);

  const tCanvas = document.createElement('canvas');
  tCanvas.width = 162;
  tCanvas.height = 216;
  tCanvas.getContext('2d').drawImage(canvas, 0, 0, 162, 216);
  const thumbSrc = tCanvas.toDataURL('image/jpeg', 0.72);

  canvas.width = 0;
  canvas.height = 0;
  tCanvas.width = 0;
  tCanvas.height = 0;
  return { src, thumbSrc };
}

export const SAMPLE_CATALOG = [
  {
    id: 'form-light',
    title: 'Form & Light — Issue 04',
    subtitle: 'Architecture Magazine · 8 Pages',
    coverPreview: './assets/arch-cover.jpg',
    author: 'Form & Light Press',
  },
  {
    id: 'osteria-verde',
    title: 'Osteria Verde — Menu',
    subtitle: 'Restaurant Menu · 6 Pages',
    coverPreview: './assets/arch-interior.jpg',
    author: 'Osteria Verde Kitchen',
  },
  {
    id: 'atelier-objects',
    title: 'Atelier Objects — 2026',
    subtitle: 'Product Lookbook · 6 Pages',
    coverPreview: './assets/ceramics.jpg',
    author: 'Atelier Objects Studio',
  },
];

const builtBookCache = new Map();

export async function buildSampleBook(sampleId = 'form-light') {
  if (builtBookCache.has(sampleId)) {
    return builtBookCache.get(sampleId);
  }

  // Wait briefly for web fonts so canvas text looks razor sharp
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 900)),
    ]);
  } catch {
    // Fallback gracefully to system serif/sans
  }

  const [archCover, archInterior, ceramics] = await Promise.all([
    loadImg('./assets/arch-cover.jpg'),
    loadImg('./assets/arch-interior.jpg'),
    loadImg('./assets/ceramics.jpg'),
  ]);

  let result;
  if (sampleId === 'osteria-verde') {
    result = buildOsteriaMenu(archInterior);
  } else if (sampleId === 'atelier-objects') {
    result = buildAtelierCatalog(archCover, archInterior, ceramics);
  } else {
    result = buildFormAndLightMagazine(archCover, archInterior, ceramics);
  }

  builtBookCache.set(sampleId, result);
  return result;
}

/* --------------------------------------------------------------------------
   1. FORM & LIGHT — Architecture Magazine (8 pages)
   -------------------------------------------------------------------------- */
function buildFormAndLightMagazine(archCover, archInterior, ceramics) {
  const drawers = [
    // P1: Front Cover
    (ctx) => {
      ctx.fillStyle = '#E8E3DA';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, archCover, 0, 0, PAGE_W, PAGE_H, 0.5);

      // Subtle atmospheric scrims for immaculate cover legibility
      const topGrad = ctx.createLinearGradient(0, 0, 0, 380);
      topGrad.addColorStop(0, 'rgba(20, 22, 24, 0.42)');
      topGrad.addColorStop(1, 'rgba(20, 22, 24, 0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, PAGE_W, 380);

      const botGrad = ctx.createLinearGradient(0, PAGE_H - 360, 0, PAGE_H);
      botGrad.addColorStop(0, 'rgba(18, 16, 12, 0)');
      botGrad.addColorStop(1, 'rgba(18, 16, 12, 0.68)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, PAGE_H - 360, PAGE_W, 360);

      ctx.fillStyle = '#FAF8F4';
      ctx.textAlign = 'center';
      ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
      ctx.letterSpacing = '4px';
      ctx.fillText('ISSUE 04  ·  AUTUMN 2026', PAGE_W / 2, 78);

      ctx.font = '600 94px "Newsreader", Georgia, serif';
      ctx.letterSpacing = '-2px';
      ctx.fillText('Form & Light', PAGE_W / 2, 182);

      drawHairline(ctx, 180, PAGE_H - 178, PAGE_W - 180, PAGE_H - 178, 'rgba(250,248,244,0.45)', 1);

      ctx.font = 'italic 30px "Newsreader", Georgia, serif';
      ctx.letterSpacing = '0px';
      ctx.fillText('Quiet spaces in stone, limewash & timber', PAGE_W / 2, PAGE_H - 122);

      ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
      ctx.letterSpacing = '2.5px';
      ctx.fillStyle = 'rgba(250,248,244,0.85)';
      ctx.fillText('KYOTO   ·   MALLORCA   ·   COPENHAGEN', PAGE_W / 2, PAGE_H - 72);
    },

    // P2: Editor's Note & Contents
    (ctx) => {
      ctx.fillStyle = '#FAF8F2';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      ctx.fillStyle = '#8C8478';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('CONTENTS & NOTE', 72, 92);
      drawHairline(ctx, 72, 108, PAGE_W - 72, 108);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 54px "Newsreader", Georgia, serif';
      ctx.fillText('On Slow', 72, 198);
      ctx.font = 'italic 54px "Newsreader", Georgia, serif';
      ctx.fillText('Architecture', 72, 256);

      ctx.font = '400 20px "Newsreader", Georgia, serif';
      ctx.fillStyle = '#3B3832';
      const note =
        'When we strip away ornamentation, what remains is proportion, shadow, and the honest grain of material. This issue visits three residences shaped by shifting daylight rather than spectacle.';
      wrapText(ctx, note, 72, 326, 460, 32);

      const note2 =
        'Every photograph was made on natural light alone between six and nine in the morning—hours when concrete warms and plaster breathes.';
      wrapText(ctx, note2, 72, 492, 460, 32);

      ctx.font = 'italic 19px "Newsreader", Georgia, serif';
      ctx.fillStyle = '#1C1B19';
      ctx.fillText('— Elena Lindqvist, Editor', 72, 624);

      drawHairline(ctx, 72, 684, PAGE_W - 72, 684);

      const items = [
        ['03', 'Courtyard Study', 'Warm limewash & travertine'],
        ['04', 'The Grammar of Daylight', 'Essay on proportion and rest'],
        ['05', 'Thrown by Hand', 'Unglazed stoneware vessels'],
        ['06', 'Material Index', 'Specifications & surface notes'],
        ['07', 'Epilogue', 'Morning pavilion in cedar'],
      ];

      let iy = 742;
      for (const [pg, title, desc] of items) {
        ctx.fillStyle = '#B84A32';
        ctx.font = '500 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(pg, 72, iy);

        ctx.fillStyle = '#1C1B19';
        ctx.font = '500 22px "Newsreader", Georgia, serif';
        ctx.fillText(title, 128, iy);

        ctx.fillStyle = '#756F65';
        ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(desc, PAGE_W - 72, iy - 1);
        ctx.textAlign = 'left';

        drawHairline(ctx, 72, iy + 20, PAGE_W - 72, iy + 20, 'rgba(28,27,25,0.09)');
        iy += 62;
      }

      drawFolioFooter(ctx, 'FORM & LIGHT · ISSUE 04', '02');
    },

    // P3: Full Framed Photography
    (ctx) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      drawCoverImage(ctx, archInterior, 64, 72, PAGE_W - 128, PAGE_H - 224, 0.45);

      drawHairline(ctx, 64, PAGE_H - 120, PAGE_W - 64, PAGE_H - 120, 'rgba(28,27,25,0.12)');
      ctx.fillStyle = '#1C1B19';
      ctx.font = 'italic 19px "Newsreader", Georgia, serif';
      ctx.fillText('Plate 01 — South-facing living room, limewash plaster over sandstone.', 64, PAGE_H - 86);

      drawFolioFooter(ctx, 'COURTYARD RESIDENCE', '03');
    },

    // P4: Editorial Essay
    (ctx) => {
      ctx.fillStyle = '#F7F3EC';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      ctx.fillStyle = '#B84A32';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('CHAPTER I  ·  ESSAY', 72, 92);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 56px "Newsreader", Georgia, serif';
      ctx.fillText('The Grammar', 72, 174);
      ctx.font = 'italic 56px "Newsreader", Georgia, serif';
      ctx.fillText('of Daylight', 72, 232);

      drawHairline(ctx, 72, 268, PAGE_W - 72, 268);

      // Left column
      ctx.fillStyle = '#2F2C27';
      ctx.font = '400 19px "Newsreader", Georgia, serif';
      wrapText(
        ctx,
        'Sunlight behaves less like illumination and more like a sculptor. Across a single afternoon, a recessed doorway becomes a sundial, slowly redrawing the geometry of a room without moving a single chair.',
        72,
        326,
        340,
        31
      );
      wrapText(
        ctx,
        'In the Mediterranean courtyards we visited, walls are finished thickly by hand. The slight ripples catch grazing light, replacing sterile flatness with quiet visual warmth.',
        72,
        546,
        340,
        31
      );

      // Right column
      wrapText(
        ctx,
        'Floor planes remain equally restrained: wide oak planks swept pale with soap, woven jute underfoot, and low honed travertine tables anchored near the hearth.',
        452,
        326,
        340,
        31
      );
      wrapText(
        ctx,
        'By rejecting harsh recessed spotlights, evening arrives gradually—candlelight and paper lanterns restoring intimacy to rooms that belong equally to dawn and dusk.',
        452,
        516,
        340,
        31
      );

      // Pull quote block
      ctx.fillStyle = 'rgba(184, 74, 50, 0.08)';
      ctx.fillRect(72, 744, PAGE_W - 144, 214);
      ctx.fillStyle = '#B84A32';
      ctx.fillRect(72, 744, 4, 214);

      ctx.fillStyle = '#1C1B19';
      ctx.font = 'italic 30px "Newsreader", Georgia, serif';
      wrapText(
        ctx,
        '“A generous room does not ask to be decorated; it asks only for quiet proportions and a window facing the morning.”',
        110,
        812,
        PAGE_W - 220,
        44
      );

      drawFolioFooter(ctx, 'ESSAY · ELENA LINDQVIST', '04');
    },

    // P5: Ceramics Study Plate
    (ctx) => {
      ctx.fillStyle = '#FAF8F4';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      ctx.fillStyle = '#8C8478';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('OBJECT STUDY  ·  CERAMICS', 64, 82);

      drawCoverImage(ctx, ceramics, 64, 108, PAGE_W - 128, PAGE_H - 280, 0.55);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 22px "Newsreader", Georgia, serif';
      ctx.fillText('Unglazed Stoneware Trio', 64, PAGE_H - 122);

      ctx.fillStyle = '#5F5A52';
      ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Bone slip, warm iron clay, and raw terracotta on honed travertine plinth.', 64, PAGE_H - 92);

      drawFolioFooter(ctx, 'ATELIER STUDY', '05');
    },

    // P6: Material Index Table
    (ctx) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      ctx.fillStyle = '#8C8478';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('SPECIFICATION INDEX', 72, 92);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 46px "Newsreader", Georgia, serif';
      ctx.fillText('Materials & Provenance', 72, 162);
      drawHairline(ctx, 72, 198, PAGE_W - 72, 198, '#1C1B19', 1.5);

      const specs = [
        ['01', 'Travertine', 'Honed, unfilled', 'Tivoli, Italy', '#E2D8C7'],
        ['02', 'Limewash Plaster', 'Hand-troweled matte', 'Mallorca, Spain', '#D5CBBF'],
        ['03', 'White Oak', 'Soap-finished wide plank', 'Jutland, Denmark', '#C5A983'],
        ['04', 'Raw Concrete', 'Board-formed cedar', 'Kyoto, Japan', '#ABA69E'],
        ['05', 'Stoneware Clay', 'High-fire unglazed', 'Alentejo, Portugal', '#B57B5E'],
        ['06', 'Belgian Linen', 'Heavy 380 gsm undyed', 'Kortrijk, Belgium', '#E8E1D4'],
      ];

      let y = 264;
      for (const [num, mat, finish, origin, swatch] of specs) {
        ctx.fillStyle = swatch;
        ctx.fillRect(72, y - 34, 48, 48);
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.strokeRect(72, y - 34, 48, 48);

        ctx.fillStyle = '#8C8478';
        ctx.font = '500 13px "JetBrains Mono", monospace';
        ctx.fillText(num, 144, y - 14);

        ctx.fillStyle = '#1C1B19';
        ctx.font = '600 22px "Newsreader", Georgia, serif';
        ctx.fillText(mat, 144, y + 12);

        ctx.fillStyle = '#5B574F';
        ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(finish, 412, y - 2);

        ctx.fillStyle = '#7D766B';
        ctx.textAlign = 'right';
        ctx.fillText(origin, PAGE_W - 72, y - 2);
        ctx.textAlign = 'left';

        drawHairline(ctx, 72, y + 42, PAGE_W - 72, y + 42, 'rgba(28,27,25,0.1)');
        y += 112;
      }

      ctx.fillStyle = '#7D766B';
      ctx.font = 'italic 16px "Newsreader", Georgia, serif';
      ctx.fillText('All surfaces selected for patina, repairability, and low embodied carbon.', 72, PAGE_H - 110);

      drawFolioFooter(ctx, 'MATERIAL INDEX', '06');
    },

    // P7: Visual Epilogue
    (ctx) => {
      ctx.fillStyle = '#1C1B19';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, archCover, 0, 0, PAGE_W, 690, 0.72);

      ctx.fillStyle = '#FAF8F4';
      ctx.font = 'italic 36px "Newsreader", Georgia, serif';
      wrapText(
        ctx,
        '“Shelter is where timber meets rain, and stillness finds room to breathe.”',
        72,
        796,
        PAGE_W - 144,
        52
      );

      drawHairline(ctx, 72, 956, 220, 956, 'rgba(250,248,244,0.35)');
      ctx.fillStyle = 'rgba(250,248,244,0.7)';
      ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('TEA PAVILION  ·  HIGASHIYAMA, KYOTO', 72, 992);

      drawFolioFooter(ctx, 'EPILOGUE', '07', 'rgba(250,248,244,0.55)');
    },

    // P8: Back Cover
    (ctx) => {
      ctx.fillStyle = '#2A2723';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);

      ctx.strokeStyle = 'rgba(250,248,244,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(56, 56, PAGE_W - 112, PAGE_H - 112);

      ctx.fillStyle = '#FAF8F4';
      ctx.textAlign = 'center';
      ctx.font = '500 42px "Newsreader", Georgia, serif';
      ctx.fillText('Form & Light', PAGE_W / 2, PAGE_H / 2 - 24);

      ctx.fillStyle = 'rgba(250,248,244,0.68)';
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('INDEPENDENT JOURNAL OF ARCHITECTURE & CRAFT', PAGE_W / 2, PAGE_H / 2 + 18);

      ctx.fillStyle = 'rgba(250,248,244,0.5)';
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillText('Published digitally with FolioPress · Ad-Free & Unwatermarked', PAGE_W / 2, PAGE_H - 112);
    },
  ];

  return packageSample('form-light', 'Form & Light — Issue 04', drawers);
}

/* --------------------------------------------------------------------------
   2. OSTERIA VERDE — Restaurant Menu (6 pages)
   -------------------------------------------------------------------------- */
function buildOsteriaMenu(archInterior) {
  const menuRow = (ctx, y, name, desc, price) => {
    ctx.fillStyle = '#1D241C';
    ctx.font = '600 22px "Newsreader", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(name, 88, y);

    ctx.fillStyle = '#8B5A2B';
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(price, PAGE_W - 88, y - 1);

    ctx.fillStyle = '#5D6158';
    ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(desc, 88, y + 25);

    drawHairline(ctx, 88, y + 46, PAGE_W - 88, y + 46, 'rgba(29,36,28,0.09)');
  };

  const drawers = [
    // Cover
    (ctx) => {
      ctx.fillStyle = '#243126';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.strokeStyle = 'rgba(232, 224, 206, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(52, 52, PAGE_W - 104, PAGE_H - 104);
      ctx.lineWidth = 0.75;
      ctx.strokeRect(64, 64, PAGE_W - 128, PAGE_H - 128);

      ctx.fillStyle = '#E8E0CE';
      ctx.textAlign = 'center';
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('EST. 2018  ·  SEASONAL KITCHEN', PAGE_W / 2, 220);

      ctx.font = '500 84px "Newsreader", Georgia, serif';
      ctx.fillText('Osteria', PAGE_W / 2, 470);
      ctx.font = 'italic 84px "Newsreader", Georgia, serif';
      ctx.fillText('Verde', PAGE_W / 2, 558);

      drawHairline(ctx, PAGE_W / 2 - 70, 620, PAGE_W / 2 + 70, 620, 'rgba(232,224,206,0.5)');

      ctx.font = '400 21px "Newsreader", Georgia, serif';
      ctx.fillStyle = 'rgba(232,224,206,0.84)';
      ctx.fillText('Wood-Fired Dinner Menu & Natural Wine', PAGE_W / 2, 672);

      ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(232,224,206,0.6)';
      ctx.fillText('AUTUMN HARVEST EDITION', PAGE_W / 2, PAGE_H - 118);
    },

    // Antipasti & Primi
    (ctx) => {
      ctx.fillStyle = '#FAF6EE';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.strokeStyle = 'rgba(36,49,38,0.16)';
      ctx.strokeRect(42, 42, PAGE_W - 84, PAGE_H - 84);

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 44px "Newsreader", Georgia, serif';
      ctx.fillText('Antipasti', PAGE_W / 2, 134);
      drawHairline(ctx, 290, 156, PAGE_W - 290, 156, '#8B5A2B');

      menuRow(ctx, 224, 'Castelvetrano Olives', 'Warm citrus peel, fennel pollen, crushed rosemary', '€7');
      menuRow(ctx, 316, 'Focaccia & Whipped Ricotta', '48-hour sourdough, wildflower honey, flaky sea salt', '€11');
      menuRow(ctx, 408, 'Burrata & Roasted Figs', 'Aged balsamic reduction, toasted pistachio, basil oil', '€16');
      menuRow(ctx, 500, 'Beef Carpaccio', 'Lemon emulsion, shaved parmigiano, crispy capers', '€18');

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 44px "Newsreader", Georgia, serif';
      ctx.fillText('Primi — Handmade Pasta', PAGE_W / 2, 650);
      drawHairline(ctx, 250, 672, PAGE_W - 250, 672, '#8B5A2B');

      menuRow(ctx, 740, 'Tagliatelle al Tartufo', 'Hand-cut egg ribbon, cultured butter, black autumn truffle', '€26');
      menuRow(ctx, 832, 'Cacio e Pepe', 'Tonnarelli pasta, aged pecorino romano, Tellicherry pepper', '€19');
      menuRow(ctx, 924, 'Pappardelle Ragù', 'Slow-braised wild boar, juniper, San Marzano tomato', '€24');

      drawFolioFooter(ctx, 'OSTERIA VERDE', '02');
    },

    // Secondi & Sides
    (ctx) => {
      ctx.fillStyle = '#FAF6EE';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.strokeStyle = 'rgba(36,49,38,0.16)';
      ctx.strokeRect(42, 42, PAGE_W - 84, PAGE_H - 84);

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 44px "Newsreader", Georgia, serif';
      ctx.fillText('Secondi — From the Hearth', PAGE_W / 2, 134);
      drawHairline(ctx, 240, 156, PAGE_W - 240, 156, '#8B5A2B');

      menuRow(ctx, 226, 'Branzino al Forno', 'Line-caught sea bass, olive tapenade, charred fennel', '€32');
      menuRow(ctx, 318, 'Herb-Crusted Lamb Rack', 'Wood-roasted, saffron polenta, salsa verde', '€38');
      menuRow(ctx, 410, 'Crispy Maitake Mushrooms', 'Smoked chestnut purée, thyme jus, grilled lemon', '€24');
      menuRow(ctx, 502, 'Bistecca Fiorentina (for two)', 'Dry-aged T-bone over oak embers, rosemary salt', '€78');

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 38px "Newsreader", Georgia, serif';
      ctx.fillText('Contorni', PAGE_W / 2, 650);
      drawHairline(ctx, 320, 672, PAGE_W - 320, 672, '#8B5A2B');

      menuRow(ctx, 738, 'Charred Broccolini', 'Chili flake, garlic confit, lemon zest', '€9');
      menuRow(ctx, 830, 'Rosemary Roasted Potatoes', 'Duck fat or olive oil, sea salt', '€9');
      menuRow(ctx, 922, 'Shaved Fennel & Citrus Salad', 'Blood orange, mint, extra virgin olive oil', '€10');

      drawFolioFooter(ctx, 'WOOD-FIRED KITCHEN', '03');
    },

    // Dolci & Chef's Table
    (ctx) => {
      ctx.fillStyle = '#FAF6EE';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, archInterior, 64, 68, PAGE_W - 128, 390, 0.5);

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 44px "Newsreader", Georgia, serif';
      ctx.fillText('Dolci', PAGE_W / 2, 540);
      drawHairline(ctx, 330, 560, PAGE_W - 330, 560, '#8B5A2B');

      menuRow(ctx, 632, 'Classic Tiramisu', 'Espresso-soaked savoiardi, whipped mascarpone, cocoa', '€12');
      menuRow(ctx, 724, 'Olive Oil Citrus Cake', 'Crème fraîche, candied blood orange peel', '€11');
      menuRow(ctx, 816, 'Affogato al Caffè', 'Fior di latte gelato drowned in hot house espresso', '€9');

      ctx.fillStyle = '#243126';
      ctx.fillRect(88, 916, PAGE_W - 176, 128);
      ctx.fillStyle = '#E8E0CE';
      ctx.textAlign = 'center';
      ctx.font = 'italic 24px "Newsreader", Georgia, serif';
      ctx.fillText('Chef’s Seasonal Tasting · 5 Courses', PAGE_W / 2, 968);
      ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(232,224,206,0.78)';
      ctx.fillText('€68 per guest  ·  Natural wine pairing +€38', PAGE_W / 2, 1004);

      drawFolioFooter(ctx, 'DOLCI & TASTING', '04');
    },

    // Cellar
    (ctx) => {
      ctx.fillStyle = '#F5F0E6';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.strokeStyle = 'rgba(36,49,38,0.16)';
      ctx.strokeRect(42, 42, PAGE_W - 84, PAGE_H - 84);

      ctx.fillStyle = '#243126';
      ctx.textAlign = 'center';
      ctx.font = 'italic 44px "Newsreader", Georgia, serif';
      ctx.fillText('Natural Wine & Aperitivi', PAGE_W / 2, 134);
      drawHairline(ctx, 250, 156, PAGE_W - 250, 156, '#8B5A2B');

      menuRow(ctx, 232, 'Negroni della Casa', 'Botanical gin, sweet vermouth, bitter orange, cedar', '€14');
      menuRow(ctx, 324, 'Bergamot Spritz', 'Pet-nat prosecco, bergamot liqueur, fresh sage', '€13');
      menuRow(ctx, 416, 'Vermentino di Sardegna (Glass)', 'Crisp sea salt, white peach, wild herbs', '€12');
      menuRow(ctx, 508, 'Orange Skin-Contact Ribolla', 'Friuli · Dried apricot, jasmine, gentle tannin', '€14');
      menuRow(ctx, 600, 'Nebbiolo d’Alba (Bottle)', 'Piedmont · Sour cherry, rose petal, cedar spice', '€58');
      menuRow(ctx, 692, 'Etna Rosso Organic (Bottle)', 'Sicily · Volcanic minerality, red currant, silky finish', '€64');
      menuRow(ctx, 784, 'House Zero-Proof Bitter', 'Gentian root, blood orange, rosemary soda', '€9');

      drawFolioFooter(ctx, 'FROM THE CELLAR', '05');
    },

    // Back Cover
    (ctx) => {
      ctx.fillStyle = '#243126';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.strokeStyle = 'rgba(232, 224, 206, 0.28)';
      ctx.strokeRect(56, 56, PAGE_W - 112, PAGE_H - 112);

      ctx.fillStyle = '#E8E0CE';
      ctx.textAlign = 'center';
      ctx.font = 'italic 48px "Newsreader", Georgia, serif';
      ctx.fillText('Reservations & Hours', PAGE_W / 2, 420);

      drawHairline(ctx, PAGE_W / 2 - 50, 456, PAGE_W / 2 + 50, 456, 'rgba(232,224,206,0.4)');

      ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(232,224,206,0.88)';
      ctx.fillText('Tuesday – Sunday  ·  17:30 – 23:00', PAGE_W / 2, 520);
      ctx.fillText('Via dei Tigli 14, Milan', PAGE_W / 2, 562);
      ctx.fillText('hello@osteriaverde.example', PAGE_W / 2, 604);

      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(232,224,206,0.52)';
      ctx.fillText('Menu published with FolioPress · Zero Ads', PAGE_W / 2, PAGE_H - 106);
    },
  ];

  return packageSample('osteria-verde', 'Osteria Verde — Menu', drawers);
}

/* --------------------------------------------------------------------------
   3. ATELIER OBJECTS — Product Catalog (6 pages)
   -------------------------------------------------------------------------- */
function buildAtelierCatalog(archCover, archInterior, ceramics) {
  const drawers = [
    // Cover
    (ctx) => {
      ctx.fillStyle = '#EAE4DA';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, ceramics, 0, 0, PAGE_W, PAGE_H, 0.5);

      const g = ctx.createLinearGradient(0, 0, 0, 320);
      g.addColorStop(0, 'rgba(24,22,19,0.48)');
      g.addColorStop(1, 'rgba(24,22,19,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, PAGE_W, 320);

      ctx.fillStyle = '#FAF8F4';
      ctx.textAlign = 'left';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('COLLECTION 2026  ·  TRADE CATALOG', 64, 78);

      ctx.font = '500 72px "Newsreader", Georgia, serif';
      ctx.fillText('Atelier', 64, 162);
      ctx.font = 'italic 72px "Newsreader", Georgia, serif';
      ctx.fillText('Objects', 64, 232);
    },

    // Index
    (ctx) => {
      ctx.fillStyle = '#FAF8F4';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 46px "Newsreader", Georgia, serif';
      ctx.fillText('Catalog Index', 72, 130);
      drawHairline(ctx, 72, 162, PAGE_W - 72, 162, '#1C1B19');

      const items = [
        ['01', 'Mora Tall Vessel', 'Wheel-thrown bone stoneware · 34 cm', '$240'],
        ['02', 'Sora Pitcher', 'Sandstone clay, looped handle · 22 cm', '$165'],
        ['03', 'Tierra Low Jar', 'Raw unglazed terracotta · 16 cm', '$120'],
        ['04', 'Kobe Linen Sofa', 'Belgian linen, solid oak frame · 240 cm', '$3,400'],
        ['05', 'Travertine Plinth Table', 'Honed Italian stone · 130 × 70 cm', '$2,150'],
      ];

      let y = 246;
      for (const [n, name, spec, price] of items) {
        ctx.fillStyle = '#B84A32';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillText(n, 72, y);

        ctx.fillStyle = '#1C1B19';
        ctx.font = '600 24px "Newsreader", Georgia, serif';
        ctx.fillText(name, 128, y);

        ctx.fillStyle = '#6A655D';
        ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(spec, 128, y + 28);

        ctx.fillStyle = '#1C1B19';
        ctx.font = '500 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(price, PAGE_W - 72, y);
        ctx.textAlign = 'left';

        drawHairline(ctx, 72, y + 58, PAGE_W - 72, y + 58, 'rgba(28,27,25,0.1)');
        y += 124;
      }

      ctx.fillStyle = '#756F65';
      ctx.font = 'italic 17px "Newsreader", Georgia, serif';
      ctx.fillText('All pieces are produced in numbered seasonal batches. Trade pricing on request.', 72, PAGE_H - 110);
      drawFolioFooter(ctx, 'ATELIER OBJECTS', '02');
    },

    // Vessel Spread
    (ctx) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, ceramics, 64, 72, PAGE_W - 128, 700, 0.62);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 32px "Newsreader", Georgia, serif';
      ctx.fillText('Mora, Sora & Tierra Set', 64, 846);

      ctx.fillStyle = '#5B574F';
      ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
      wrapText(
        ctx,
        'Hand-built in small batches and fired at 1,240°C for a quiet, chalky matte finish. Sold individually or as a curated gallery trio.',
        64,
        894,
        PAGE_W - 128,
        28
      );

      ctx.fillStyle = '#1C1B19';
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillText('SKU: AO-26-SET   ·   SET PRICE: $490', 64, 1004);
      drawFolioFooter(ctx, 'VESSEL COLLECTION', '03');
    },

    // Living Room Spread
    (ctx) => {
      ctx.fillStyle = '#F7F3EC';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, archInterior, 64, 72, PAGE_W - 128, 660, 0.52);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 30px "Newsreader", Georgia, serif';
      ctx.fillText('Living Room System', 64, 800);

      // Finish swatches
      const swatches = [
        ['Oat Linen', '#DFD6C7'],
        ['Sandstone', '#C7B8A2'],
        ['Travertine', '#D7CCBB'],
        ['Natural Oak', '#AE8E67'],
      ];
      let sx = 64;
      for (const [label, col] of swatches) {
        ctx.fillStyle = col;
        ctx.fillRect(sx, 838, 160, 56);
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.strokeRect(sx, 838, 160, 56);
        ctx.fillStyle = '#5B574F';
        ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(label, sx, 920);
        sx += 190;
      }

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillText('LEAD TIME: 6–8 WEEKS  ·  MADE TO ORDER', 64, 996);
      drawFolioFooter(ctx, 'FURNITURE & FINISHES', '04');
    },

    // Pavilion Edition
    (ctx) => {
      ctx.fillStyle = '#FAF8F4';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      drawCoverImage(ctx, archCover, 64, 72, PAGE_W - 128, 700, 0.5);

      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 32px "Newsreader", Georgia, serif';
      ctx.fillText('Architectural Commissions', 64, 846);
      ctx.fillStyle = '#5B574F';
      ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
      wrapText(
        ctx,
        'We partner with architects and hospitality studios worldwide on bespoke stone plinths, outdoor seating, and site-specific ceramic installations.',
        64,
        894,
        PAGE_W - 128,
        28
      );
      drawFolioFooter(ctx, 'BESPOKE PROJECTS', '05');
    },

    // Back Cover
    (ctx) => {
      ctx.fillStyle = '#EAE4DA';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      ctx.fillStyle = '#1C1B19';
      ctx.textAlign = 'center';
      ctx.font = '500 46px "Newsreader", Georgia, serif';
      ctx.fillText('Atelier Objects', PAGE_W / 2, 490);
      ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#5B574F';
      ctx.fillText('studio@atelierobjects.example', PAGE_W / 2, 540);
      ctx.fillText('Copenhagen  ·  Worldwide Crated Shipping', PAGE_W / 2, 574);
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#847F75';
      ctx.fillText('Digital Catalog created free with FolioPress', PAGE_W / 2, PAGE_H - 102);
    },
  ];

  return packageSample('atelier-objects', 'Atelier Objects — 2026', drawers);
}

function packageSample(id, title, drawers) {
  const pages = drawers.map((fn, i) => {
    const { src, thumbSrc } = renderPageCanvas(fn);
    return {
      index: i,
      number: i + 1,
      label: String(i + 1),
      width: PAGE_W,
      height: PAGE_H,
      src,
      thumbSrc,
      rotation: 0,
    };
  });

  return {
    id,
    title,
    pageCount: pages.length,
    pages,
    aspectRatio: PAGE_W / PAGE_H,
    rawBuffer: null,
  };
}
