import { BrandPicture } from "@/components/brand/picture";
import { cn } from "@/lib/cn";
import { KICA_LOGO_ALT, KICA_LOGO_WHITE, MOSQUE_PHOTO } from "@/lib/brand";

/**
 * The login page's photo side (desktop only): the mosque photo in grayscale
 * under a navy overlay, so white text stays at least 4.5:1 on its brightest
 * part (DESIGN.md §14). The photo has no people in it.
 */
export function PhotoPanel({ className }: { className?: string }) {
  return (
    <aside
      aria-label="About the school"
      data-surface="dark"
      className={cn("relative isolate overflow-hidden bg-primary-900 text-white", className)}
    >
      <BrandPicture
        source={MOSQUE_PHOTO}
        alt=""
        fill
        sizes="50vw"
        className="-z-20 object-cover grayscale"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-primary-900 via-primary-900/85 to-primary-900/75" />
      <div className="flex w-full flex-col justify-between gap-10 p-10 xl:p-14">
        <div className="flex items-center gap-3 text-small text-sidebar-text">
          <span>A project of</span>
          <BrandPicture source={KICA_LOGO_WHITE} alt={KICA_LOGO_ALT} displayWidth={150} className="h-auto w-[150px]" />
        </div>
        <div className="max-w-[480px]">
          <p className="font-display text-hero text-balance">Darul-Arqam Islamic School &amp; Culture Center</p>
          <span aria-hidden="true" className="mt-4 block h-[3px] w-16 rounded-full bg-gold-400" />
          <p className="mt-4 text-h2 font-normal text-sidebar-text">
            <span lang="ar" dir="rtl">
              دار الأرقم
            </span>
          </p>
          <p className="mt-4 text-body text-pretty text-sidebar-text">
            Qur&rsquo;an, Islamic Studies, Language and Character classes in Yangju.
          </p>
        </div>
        <p className="text-small text-sidebar-text">Yangju-si, Gyeonggi-do</p>
      </div>
    </aside>
  );
}
