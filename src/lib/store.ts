// The App Store and Discord facts the home page quotes, from the snapshot in
// src/data/store.json (npm run store). Nothing here goes online.
import data from "../data/store.json";
import type { Lang } from "../i18n/languages";

/** A rating is shown only once enough people have rated Narra in that storefront. */
export const MIN_RATINGS = 20;

type Entry = { country: string; price: string; currency: string; rating: number | null; ratingCount: number };
const appStore = data.appStore as Record<Lang, Entry>;

/** Narra's price in the storefront this language is most likely read in ("₺249,99", "6,00 €"). */
export const priceFor = (lang: Lang): string => appStore[lang]?.price ?? appStore.en.price;

/** The minimum iOS version, e.g. "17.6". */
export const minimumOs: string = data.minimumOs;

/** The storefront's rating with the count, or undefined while there are too few ratings. */
export function ratingFor(lang: Lang): { rating: string; count: string } | undefined {
  const entry = appStore[lang] ?? appStore.en;
  if (entry.rating == null || entry.ratingCount < MIN_RATINGS) return undefined;
  const locale = lang === "la" ? "en" : lang;
  return {
    rating: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(entry.rating),
    count: new Intl.NumberFormat(locale).format(entry.ratingCount),
  };
}

/** Discord members, rounded down to the hundred and written for the language ("2.800"). */
export function discordMembers(lang: Lang): string {
  const rounded = Math.floor(data.discord.members / 100) * 100;
  return new Intl.NumberFormat(lang === "la" ? "en" : lang).format(rounded);
}

/** Fills {name} tokens in a translated string. */
export const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
