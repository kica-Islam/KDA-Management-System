/**
 * Logo files and the public address (DESIGN.md §14 "Logo usage"). The files
 * are made from public/logo.jpeg; keep that file as the master.
 */

/** Production address: Open Graph links and the email logo always point here. */
export const SITE_URL = "https://kda.kicaislam.org";

export const LOGO_ALT = "Darul-Arqam Islamic School & Culture Center logo";

/** Full badge, cropped to a circle (transparent corners). For 40 px and larger. */
export const LOGO_BADGE = "/brand/logo-512.png";

/** Central emblem on a navy disc, without lettering. For 40 px and smaller. */
export const LOGO_EMBLEM = "/brand/emblem-128.png";

/** Absolute URL of the logo in emails (shown at 72 px, file 192 px). */
export const EMAIL_LOGO_URL = `${SITE_URL}/brand/logo-email.png`;

/**
 * Images from kicaislam.org (the parent association's site), optimised into
 * public/kica: WebP with a PNG/JPG fallback. Used on navy only (DESIGN.md §14).
 */
export const KICA_LOGO_WHITE = { webp: "/kica/kica-logo-white.webp", fallback: "/kica/kica-logo-white.png", width: 640, height: 218 };
export const KICA_LOGO_ALT = "Korea Islamic Culture Association (KICA)";

/** Mosque interior, no people. Always under a navy overlay; decorative (empty alt). */
export const MOSQUE_PHOTO = { webp: "/kica/mosque-interior.webp", fallback: "/kica/mosque-interior.jpg", width: 1024, height: 576 };
