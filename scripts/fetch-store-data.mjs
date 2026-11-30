// Fetches the facts the home page quotes from the outside world and writes them to
// src/data/store.json, which is committed. The build never goes online, and visitors'
// browsers never ask Apple or Discord anything: the numbers are a snapshot taken here.
//
//  - App Store (iTunes Search API, public, no key): the price in each language's main
//    storefront (tr -> Turkey, de -> Germany, ...), its rating there, and the minimum iOS.
//    Apple formats the price for that storefront ("$5.00", "5,99 €", "₺199,99").
//    A storefront where Narra isn't sold falls back to the US one.
//  - Discord (public invite endpoint): the approximate member count of the developer's server.
//
// Usage: npm run store   (re-run when the price changes or to refresh the counts)
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(SITE, "src/data/store.json");
const APP_ID = "6818847551";
const DISCORD_INVITE = "3Sm26Urvrw";
const FALLBACK = "us";

// The storefront each site language is most likely read in. Persian and Latin have no
// storefront of their own, so they show the US price.
const STOREFRONTS = {
  en: "us", tr: "tr", es: "es", fr: "fr", de: "de", it: "it", pt: "br", cs: "cz", fa: "us",
  ru: "ru", ja: "jp", ko: "kr", "zh-Hans": "cn", "zh-Hant": "tw", ar: "sa", vi: "vn", la: "us",
};

async function getJSON(url) {
  const res = await fetch(url, { headers: { "User-Agent": "narraweb-store-data" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

// Apple writes some non-US dollars as a bare "$" (Taiwan: "$150.00"). Next to a US price on
// the same site that reads as US dollars, so the bare sign becomes the currency's own
// ("NT$150.00").
function unambiguous(price, currency) {
  if (currency === "USD" || !/(^|[^A-Z])\$/.test(price)) return price;
  const sign = new Intl.NumberFormat("en", { style: "currency", currency }).formatToParts(1).find((p) => p.type === "currency")?.value;
  return sign && sign !== "$" ? price.replace(/(^|[^A-Z])\$/, `$1${sign}`) : price;
}

async function lookup(country) {
  const data = await getJSON(`https://itunes.apple.com/lookup?id=${APP_ID}&country=${country}`);
  const app = data.results?.[0];
  if (!app) return undefined;
  return {
    country,
    price: unambiguous(app.formattedPrice, app.currency),
    currency: app.currency,
    rating: typeof app.averageUserRating === "number" ? Math.round(app.averageUserRating * 10) / 10 : null,
    ratingCount: app.userRatingCount ?? 0,
    minimumOs: app.minimumOsVersion,
  };
}

const cache = new Map();
const store = async (country) => {
  if (!cache.has(country)) cache.set(country, await lookup(country));
  return cache.get(country);
};

const fallback = await store(FALLBACK);
if (!fallback) throw new Error("Narra isn't in the US App Store lookup; nothing written.");

const appStore = {};
for (const [lang, country] of Object.entries(STOREFRONTS)) {
  const found = await store(country);
  if (!found) console.warn(`${lang}: not sold in ${country}, using ${FALLBACK}`);
  const { minimumOs, ...entry } = found ?? fallback;
  appStore[lang] = entry;
  console.log(`${lang.padEnd(8)}${entry.country}  ${entry.price}  rating ${entry.rating ?? "-"} (${entry.ratingCount})`);
}

const invite = await getJSON(`https://discord.com/api/v9/invites/${DISCORD_INVITE}?with_counts=true`);
const members = invite.approximate_member_count;
if (typeof members !== "number") throw new Error("Discord invite returned no member count; nothing written.");
console.log(`discord   ${members} members`);

const out = {
  fetched: new Date().toISOString().slice(0, 10),
  minimumOs: fallback.minimumOs,
  appStore,
  discord: { members },
};
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${path.relative(SITE, OUT)}`);
