import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "Manan AI", short_name: "Manan", description: "Useful notes from your conversations.", start_url: "/dashboard", display: "standalone", background_color: "#f8f8fa", theme_color: "#f8f8fa", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
