import fs from "fs";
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
    const pkgName = "@sparticuz/chromium";
    const chromiumMod = (await import(/* webpackIgnore: true */ pkgName)) as {
      default: { executablePath: () => Promise<string>; args: string[] };
    };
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
