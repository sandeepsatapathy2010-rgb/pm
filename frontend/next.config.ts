import type { NextConfig } from "next";

// The app ships as a static export served by FastAPI. The dev server is separate,
// so it forwards API calls to the running container.
const nextConfig: NextConfig =
  process.env.NODE_ENV === "development"
    ? {
        rewrites: async () => [
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:8000/api/:path*",
          },
        ],
      }
    : { output: "export" };

export default nextConfig;
