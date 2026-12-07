import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Screenshot runs hide the dev badge so it never covers the page.
  devIndicators: process.env.SOUND_CITY_SCREENSHOT_FIXTURE === "1" ? false : undefined,
};

export default nextConfig;
