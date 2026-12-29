import { CityOption } from "../types";

export const CITIES: CityOption[] = [
  { id: "cairo", nameAr: "القاهرة", nameEn: "Cairo", lat: 30.0444, lng: 31.2357, method: "Egyptian" },
  { id: "alexandria", nameAr: "الإسكندرية", nameEn: "Alexandria", lat: 31.2001, lng: 29.9187, method: "Egyptian" },
  { id: "giza", nameAr: "الجيزة", nameEn: "Giza", lat: 30.0131, lng: 31.2089, method: "Egyptian" },
  { id: "mansoura", nameAr: "المنصورة", nameEn: "Mansoura", lat: 31.0409, lng: 31.3785, method: "Egyptian" },
  { id: "tanta", nameAr: "طنطا", nameEn: "Tanta", lat: 30.7865, lng: 31.0004, method: "Egyptian" },
  { id: "aswan", nameAr: "أسوان", nameEn: "Aswan", lat: 24.0889, lng: 32.8998, method: "Egyptian" },
  { id: "makkah", nameAr: "مكة المكرمة", nameEn: "Makkah", lat: 21.3891, lng: 39.8579, method: "UmmAlQura" },
  { id: "madinah", nameAr: "المدينة المنورة", nameEn: "Madinah", lat: 24.5247, lng: 39.5692, method: "UmmAlQura" },
  { id: "riyadh", nameAr: "الرياض", nameEn: "Riyadh", lat: 24.7136, lng: 46.6753, method: "UmmAlQura" },
  { id: "dubai", nameAr: "دبي", nameEn: "Dubai", lat: 25.2048, lng: 55.2708, method: "Dubai" },
  { id: "kuwait", nameAr: "الكويت", nameEn: "Kuwait", lat: 29.3759, lng: 47.9774, method: "Kuwait" },
  { id: "amman", nameAr: "عمّان", nameEn: "Amman", lat: 31.9454, lng: 35.9284, method: "MuslimWorldLeague" },
  { id: "casablanca", nameAr: "الدار البيضاء", nameEn: "Casablanca", lat: 33.5731, lng: -7.5898, method: "MuslimWorldLeague" },
];

export function getCityById(id: string): CityOption {
  return CITIES.find((c) => c.id === id) ?? CITIES[0];
}

export function detectCityIdFromTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const map: Record<string, string> = {
      "Africa/Cairo": "cairo",
      "Asia/Riyadh": "riyadh",
      "Asia/Dubai": "dubai",
      "Asia/Kuwait": "kuwait",
      "Asia/Amman": "amman",
      "Africa/Casablanca": "casablanca",
    };
    return map[tz] ?? "cairo";
  } catch {
    return "cairo";
  }
}

export async function searchCitiesOnline(query: string): Promise<CityOption[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(
    q
  )}`;
  const res = await fetch(url, {
    headers: { "Accept-Language": "ar,en" },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    place_id: number;
    lat: string;
    lon: string;
    display_name: string;
    address?: { city?: string; town?: string; village?: string; state?: string; country?: string; country_code?: string };
  }>;

  return data.map((item) => {
    const cc = item.address?.country_code?.toLowerCase();
    const method: CityOption["method"] =
      cc === "eg"
        ? "Egyptian"
        : cc === "sa"
        ? "UmmAlQura"
        : cc === "ae"
        ? "Dubai"
        : cc === "kw"
        ? "Kuwait"
        : "MuslimWorldLeague";

    const shortName =
      item.address?.city ||
      item.address?.town ||
      item.address?.village ||
      item.address?.state ||
      item.display_name.split(",")[0].trim();

    const country = item.address?.country ? ` • ${item.address.country}` : "";
    return {
      id: `custom-${item.place_id}`,
      nameAr: shortName,
      nameEn: `${shortName}${country}`,
      lat: Number(item.lat),
      lng: Number(item.lon),
      method,
    };
  });
}
