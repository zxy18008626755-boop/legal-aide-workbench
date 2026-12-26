import brandMarkUrl from "../../resources/brand/current/icon.svg?url";
import { BRAND } from "@/shared/brand";

export function BrandIdentity({
  compact = false,
  showSubtitle = true,
  collapsible = false,
}: {
  compact?: boolean;
  showSubtitle?: boolean;
  collapsible?: boolean;
}) {
  return (
    <div
      data-brand-identity
      className={`flex min-w-0 items-center ${compact ? "gap-2" : "gap-3"} ${
        collapsible
          ? "group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0"
          : ""
      }`}
    >
      <img
        data-brand-mark
        src={brandMarkUrl}
        alt=""
        className={`shrink-0 object-contain shadow-sm ${
          compact
            ? "h-8 w-8 rounded-md"
            : "h-10 w-10 rounded-lg group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8"
        }`}
      />
      <div
        className={`min-w-0 leading-tight ${
          collapsible ? "group-data-[collapsible=icon]:hidden" : ""
        }`}
      >
        <div
          className={
            compact
              ? "truncate text-[11px] font-semibold text-muted-foreground"
              : "truncate text-sm font-semibold text-sidebar-foreground"
          }
        >
          {BRAND.name}
        </div>
        {showSubtitle && (
          <div
            className={
              compact
                ? "mt-0.5 truncate text-xs text-muted-foreground"
                : "mt-0.5 truncate text-xs text-sidebar-foreground/65"
            }
          >
            {BRAND.subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
