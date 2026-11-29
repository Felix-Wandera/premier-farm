import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["handlebars", "puppeteer-core", "@sparticuz/chromium"],
};

export default nextConfig;
