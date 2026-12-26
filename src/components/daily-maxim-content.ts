export interface DailyMaximViewModel {
  text: string;
  attribution: string;
  sourceUrl?: string | null;
  statusLabel?: string;
}

export const FALLBACK_DAILY_MAXIM: DailyMaximViewModel = {
  text: "法不阿贵，绳不挠曲。",
  attribution: "《韩非子·有度》",
  statusLabel: "内置法谚",
};
