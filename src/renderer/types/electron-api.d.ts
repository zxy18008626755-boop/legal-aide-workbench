import type { LegalAideApi } from "@/shared/types";

declare global {
  interface Window {
    legalAide?: LegalAideApi;
  }
}

export {};
