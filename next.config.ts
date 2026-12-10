import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Screenshot runs hide the dev badge so it never covers the page.
  devIndicators: process.env.SOUND_CITY_SCREENSHOT_FIXTURE === "1" ? false : undefined,
  // `npm run typecheck` runs after `next build` in the Vercel build command
  // and checks a superset (tests and .next/types too), so the build's own
  // TypeScript pass only repeated it.
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
