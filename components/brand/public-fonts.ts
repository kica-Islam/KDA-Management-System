import { Be_Vietnam_Pro, Cormorant_Garamond } from "next/font/google";

/*
 * Fonts of kicaislam.org, for the public pages only (/login and /enroll; DESIGN.md §3).
 * Admin screens stay on Inter. Korean and Arabic fall back to Noto (see globals.css).
 */
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  weight: ["600", "700"],
  subsets: ["latin"],
  display: "swap",
});
const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  weight: ["500", "600"],
  subsets: ["latin"],
  display: "swap",
});

/** Put on the page root: loads both fonts and switches buttons to Be Vietnam Pro. */
export const publicFonts = `${cormorant.variable} ${beVietnam.variable} brand-fonts`;
