import {
  CalculationMethod,
  Coordinates,
  PrayerTimes,
} from "adhan";
import { CityOption, PrayerItem } from "../types";

function getCalculationParams(method: CityOption["method"]) {
  switch (method) {
    case "Egyptian":
      return CalculationMethod.Egyptian();
    case "UmmAlQura":
      return CalculationMethod.UmmAlQura();
    case "Dubai":
      return CalculationMethod.Dubai();
    case "Kuwait":
      return CalculationMethod.Kuwait();
    case "MuslimWorldLeague":
    default:
      return CalculationMethod.MuslimWorldLeague();
  }
}

export function formatArabicTime(date: Date): string {
  return new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace("صباحًا", "ص")
    .replace("مساءً", "م");
}

export function formatHijriDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat("ar-EG-u-ca-islamic", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

export function formatCountdown(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
}

export interface PrayerSchedule {
  prayers: PrayerItem[];
  nextPrayer: PrayerItem;
  previousTime: Date;
  remainingMs: number;
  progressPercent: number;
  hijriDate: string;
}

export function computePrayerSchedule(city: CityOption, now: Date): PrayerSchedule {
  const coords = new Coordinates(city.lat, city.lng);
  const params = getCalculationParams(city.method);
  const todayTimes = new PrayerTimes(coords, now, params);

  const isFriday = now.getDay() === 5;
  const rawList: Array<{ key: PrayerItem["key"]; labelAr: string; time: Date }> = [
    { key: "fajr", labelAr: "الفجر", time: todayTimes.fajr },
    { key: "sunrise", labelAr: "الشروق", time: todayTimes.sunrise },
    { key: "dhuhr", labelAr: isFriday ? "الجمعة" : "الظهر", time: todayTimes.dhuhr },
    { key: "asr", labelAr: "العصر", time: todayTimes.asr },
    { key: "maghrib", labelAr: "المغرب", time: todayTimes.maghrib },
    { key: "isha", labelAr: "العشاء", time: todayTimes.isha },
  ];

  // Find next upcoming obligatory prayer (skip sunrise for main highlight unless user prefers)
  let nextIdx = rawList.findIndex((p) => p.key !== "sunrise" && p.time.getTime() > now.getTime());

  let nextTime: Date;
  let previousTime: Date;
  let nextKey: PrayerItem["key"];
  let nextLabel: string;

  if (nextIdx === -1) {
    // After Isha -> next is tomorrow's Fajr
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowTimes = new PrayerTimes(coords, tomorrow, params);
    nextTime = tomorrowTimes.fajr;
    previousTime = todayTimes.isha;
    nextKey = "fajr";
    nextLabel = "الفجر";
  } else {
    const nextItem = rawList[nextIdx];
    nextTime = nextItem.time;
    nextKey = nextItem.key;
    nextLabel = nextItem.labelAr;

    if (nextIdx === 0) {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yTimes = new PrayerTimes(coords, yesterday, params);
      previousTime = yTimes.isha;
    } else {
      // Pick previous obligatory prayer (if sunrise is between fajr and dhuhr, use fajr for smoother bar)
      const prevCandidate = rawList[nextIdx - 1];
      previousTime =
        prevCandidate.key === "sunrise" && nextIdx >= 2
          ? rawList[nextIdx - 2].time
          : prevCandidate.time;
    }
  }

  const totalSpan = Math.max(1, nextTime.getTime() - previousTime.getTime());
  const elapsed = Math.max(0, now.getTime() - previousTime.getTime());
  const progressPercent = Math.min(100, Math.max(0, (elapsed / totalSpan) * 100));
  const remainingMs = Math.max(0, nextTime.getTime() - now.getTime());

  const prayers: PrayerItem[] = rawList.map((p) => ({
    key: p.key,
    labelAr: p.labelAr,
    time: p.time,
    formattedTime: formatArabicTime(p.time),
    isNext: nextIdx !== -1 ? p.key === nextKey : p.key === "fajr",
    isPassed: nextIdx !== -1 ? p.time.getTime() <= now.getTime() : true,
  }));

  const nextPrayer: PrayerItem =
    prayers.find((p) => p.isNext) ?? {
      key: nextKey,
      labelAr: nextLabel,
      time: nextTime,
      formattedTime: formatArabicTime(nextTime),
      isNext: true,
      isPassed: false,
    };

  return {
    prayers,
    nextPrayer,
    previousTime,
    remainingMs,
    progressPercent,
    hijriDate: formatHijriDate(now),
  };
}
