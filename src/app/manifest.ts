import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dovid Logistics",
    short_name: "Dovid",
    description: "Book, manage and deliver with Dovid Logistics.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#0B1F44",
    icons: [{
      src: "/brand/dovid-app-icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    }],
  };
}
