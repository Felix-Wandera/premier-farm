import fs from "fs";
import JSZip from "jszip";
import puppeteer, { type Browser } from "puppeteer-core";

function findLocalChromiumExecutable(): string | null {
  const envPath = (process.env.CHROME_EXECUTABLE_PATH || "").trim();
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
          `${process.env.LOCALAPPDATA || ""}\\Google\\Chrome\\Application\\chrome.exe`,
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
          ]
        : [
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
          ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function launchChromiumBrowser(): Promise<Browser> {
  const localPath = findLocalChromiumExecutable();

  if (localPath) {
    return await puppeteer.launch({
      executablePath: localPath,
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });
  }

  // Fallback for Linux serverless / container deployments using @sparticuz/chromium
  try {
    const chromiumMod = await import("@sparticuz/chromium");
    const chromium = chromiumMod.default;
    const execPath = await chromium.executablePath();
    return await puppeteer.launch({
      executablePath: execPath,
      headless: true,
      args: chromium.args,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `No Chrome/Edge/Chromium browser found to render PDF. Install Chrome/Edge locally or set CHROME_EXECUTABLE_PATH. (${msg})`
    );
  }
}

export async function renderHtmlToPdfBuffer(params: {
  html: string;
  brandName: string;
  periodLabel: string;
  generatedAtEat: string;
}): Promise<Buffer> {
  const { html, brandName, periodLabel, generatedAtEat } = params;
  const browser = await launchChromiumBrowser();

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });

    const safeBrand = brandName.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safePeriod = periodLabel.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeGen = generatedAtEat.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // Native Chromium running footer on content pages (Page 1 has @page :first margin: 0)
    const footerTemplate = `
      <div style="width:100%;padding:0 16mm;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:7.5pt;color:#64748B;display:flex;justify-content:space-between;align-items:center;border-top:0.5pt solid #E2E8F0;padding-top:4px;">
        <span><strong style="color:#047857;">${safeBrand}</strong> &bull; ${safePeriod} &bull; Generated ${safeGen}</span>
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `;

    const pdfBytes = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: `<div></div>`,
      footerTemplate,
    });

    return Buffer.from(pdfBytes);
  } finally {
    await browser.close();
  }
}

/**
 * Renders every [data-export-page] section in the compiled Handlebars HTML as a
 * crisp 2x Retina PNG (natural content height, 1588px wide) with a branded footer
 * and packages all PNGs into a single .zip buffer.
 */
export async function renderHtmlToImageZipBuffer(params: {
  html: string;
  brandName: string;
  periodLabel: string;
  generatedAtEat: string;
}): Promise<Buffer> {
  const { html, brandName, periodLabel, generatedAtEat } = params;
  const browser = await launchChromiumBrowser();

  try {
    const page = await browser.newPage();
    await page.setViewport({
      width: 794,
      height: 1123,
      deviceScaleFactor: 2,
    });
    await page.setContent(html, { waitUntil: "load" });

    // Inject crisp branded footer onto each exported page block with accurate Page X of Y
    await page.evaluate(
      (brand: string, period: string, generatedAt: string) => {
        const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-export-page]"));
        const total = nodes.length;
        nodes.forEach((node, idx) => {
          const footer = document.createElement("div");
          footer.className = "image-page-footer";

          const left = document.createElement("span");
          const strong = document.createElement("strong");
          strong.style.color = "#047857";
          strong.textContent = brand;
          left.appendChild(strong);
          left.appendChild(
            document.createTextNode(` \u2022 ${period} \u2022 Generated ${generatedAt}`)
          );

          const right = document.createElement("span");
          right.textContent = `Page ${idx + 1} of ${total}`;

          footer.appendChild(left);
          footer.appendChild(right);
          node.appendChild(footer);
        });
      },
      brandName,
      periodLabel,
      generatedAtEat
    );

    const handles = await page.$$("[data-export-page]");
    if (handles.length === 0) {
      throw new Error("No report pages were found to capture as images.");
    }

    const zip = new JSZip();
    for (let i = 0; i < handles.length; i++) {
      const handle = handles[i];
      const slug = await handle.evaluate(
        (el) => el.getAttribute("data-export-page") || "Page"
      );
      const safeSlug = slug.replace(/[^a-zA-Z0-9_-]/g, "_");
      const pngBytes = await handle.screenshot({ type: "png" });
      const fileName = `${String(i + 1).padStart(2, "0")}_${safeSlug}.png`;
      zip.file(fileName, pngBytes);
      await handle.dispose();
    }

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    return zipBuffer;
  } finally {
    await browser.close();
  }
}
