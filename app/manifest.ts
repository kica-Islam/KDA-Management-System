import type { MetadataRoute } from "next";

/** Web app manifest: name and icons when the app is added to a home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KDA Management System",
    short_name: "Darul-Arqam",
    description: "Admin system for Darul-Arqam Islamic School & Culture Center.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f7f8fa",
    theme_color: "#0f2536",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
