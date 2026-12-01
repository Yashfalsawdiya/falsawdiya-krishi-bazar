import type { DailyWeatherPoint, OfficialWeatherWarning, WeatherData } from '../services/weatherService';
import { formatHindiDate } from '../lib/dateUtils';
import {
  formatWeekday,
  getHindiCondition,
  getWindDirectionHindi,
  parseLocalDate,
} from './weatherLocalization';

function parseTempNum(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return undefined;
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function getNext24hRainMm(data: WeatherData): number {
  const next24h = (data.hourly && data.hourly.length > 0 ? data.hourly : data.hourlyOutlook || []).slice(0, 24);
  if (next24h.length === 0) return data.rain || 0;
  return Number(next24h.reduce((sum, h) => sum + (h.rainMm ?? 0), 0).toFixed(1));
}

export function getDailyRiskMap(data: WeatherData): Record<string, string> {
  const dailyRiskMap: Record<string, string> = {};
  data.forecast.forEach((d: DailyWeatherPoint) => {
    const key = d.dateStr || d.day;
    const minT = parseTempNum(d.minTemp);
    const maxT = parseTempNum(d.maxTemp || d.temp);
    const rMm = d.rainMm ?? 0;
    const gMax = d.windGustsMax ?? d.windSpeedMax ?? 0;
    const wCode = d.weatherCode;

    if (wCode === 96 || wCode === 99) {
      dailyRiskMap[key] = 'ओले सतर्कता';
    } else if (rMm >= 64.5) {
      dailyRiskMap[key] = 'भारी बारिश';
    } else if (wCode === 95) {
      dailyRiskMap[key] = 'गरज-चमक';
    } else if (rMm >= 25) {
      dailyRiskMap[key] = 'तेज बारिश';
    } else if (gMax >= 38) {
      dailyRiskMap[key] = 'तेज हवा';
    } else if (minT !== undefined && minT <= 5.5) {
      dailyRiskMap[key] = 'पाला सतर्कता';
    } else if (wCode === 45 || wCode === 48) {
      dailyRiskMap[key] = 'कोहरा';
    } else if (maxT !== undefined && maxT >= 41) {
      dailyRiskMap[key] = 'लू सतर्कता';
    }
  });
  return dailyRiskMap;
}

export type WeatherSummaryTone = 'rain' | 'cold' | 'fog' | 'heat' | 'wind' | 'alert' | 'clear';

export interface WeatherSummaryPoint {
  label: string;
  text: string;
}

export interface SimpleWeatherSummary {
  tone: WeatherSummaryTone;
  statusLabel: string;
  title: string;
  todayLead: string;
  todayPoints: WeatherSummaryPoint[];
  weekPoints: WeatherSummaryPoint[];
  note: string;
}

function formatDayAndDate(d: DailyWeatherPoint, idx: number): string {
  const parsed = d.dateStr ? parseLocalDate(d.dateStr) : new Date(Date.now() + (idx + 1) * 86400000);
  return `${formatWeekday(parsed, 'hi')} (${formatHindiDate(parsed)})`;
}

export function getSimpleWeatherSummary(
  data: WeatherData,
  officialWarnings: OfficialWeatherWarning[] = []
): SimpleWeatherSummary {
  const next24h = (data.hourly && data.hourly.length > 0 ? data.hourly : data.hourlyOutlook || []).slice(0, 24);
  const rain24h = getNext24hRainMm(data);
  const maxRainProb24h = Math.max(
    0,
    ...next24h.map((h) => h.rainProb ?? 0),
    data.forecast[0]?.rainProb ?? 0
  );
  const maxGust24h = Math.max(
    data.windGusts ?? data.windSpeed ?? 0,
    ...next24h.map((h) => h.windGusts ?? h.windSpeed ?? 0)
  );
  const minNightSoon = Math.min(
    data.minTemp,
    ...[data.forecast[0], data.forecast[1]]
      .map((f) => parseTempNum(f?.minTemp))
      .filter((n): n is number => n !== undefined)
  );
  const maxDaySoon = Math.max(
    data.maxTemp,
    ...[data.forecast[0], data.forecast[1]]
      .map((f) => parseTempNum(f?.maxTemp || f?.temp))
      .filter((n): n is number => n !== undefined)
  );
  const hasFog =
    data.weatherCode === 45 ||
    data.weatherCode === 48 ||
    (data.visibility !== undefined && data.visibility < 1500) ||
    next24h.some((h) => h.weatherCode === 45 || h.weatherCode === 48 || (h.visibility !== undefined && h.visibility < 1200));

  const hasHeavyDew =
    next24h.filter((h) => (h.humidity ?? data.humidity) >= 85 && h.dewPoint !== undefined && h.temp - h.dewPoint <= 2.2)
      .length >= 2 ||
    (data.dewPoint !== undefined && data.temp - data.dewPoint <= 2.5 && data.humidity >= 75);

  const hasSevereOfficialAlert = officialWarnings.some(
    (w) => w.severity === 'Extreme' || w.severity === 'Severe'
  );

  let tone: WeatherSummaryTone = 'clear';
  let statusLabel = 'साफ व सामान्य मौसम';
  let todayLead = `आज दिन भर मौसम मुख्यतः साफ रहने की उम्मीद है; दिन में ${data.maxTemp}°C के आसपास हल्की धूप और सुबह-रात में ${data.minTemp}°C तक ठंडक रहेगी।`;

  if (hasSevereOfficialAlert) {
    const topAlert = officialWarnings.find((w) => w.severity === 'Extreme' || w.severity === 'Severe')!;
    tone = 'alert';
    statusLabel = 'विशेष मौसम चेतावनी';
    todayLead = `आज मौसम विभाग की विशेष सूचना (${topAlert.event}) जारी है, इसलिए दिन भर मौसम में तेज बदलाव रह सकता है।`;
  } else if (rain24h >= 8 || maxRainProb24h >= 55 || [65, 82, 95, 96, 99].includes(data.weatherCode ?? -1)) {
    tone = 'rain';
    statusLabel = 'बारिश के आसार';
    todayLead = `अगले 24 घंटों में आसमान में बादल छाने और बारिश होने की प्रबल संभावना (${maxRainProb24h}%${rain24h > 0 ? `, लगभग ${rain24h} mm` : ''}) बनी हुई है।`;
  } else if (minNightSoon <= 6) {
    tone = 'cold';
    statusLabel = 'तेज ठंड';
    todayLead = `आज सुबह और रात के समय अच्छी-खासी ठंड रहेगी और पारा ${minNightSoon}°C के आसपास नीचे जा सकता है।`;
  } else if (hasFog || hasHeavyDew) {
    tone = 'fog';
    statusLabel = 'सुबह कोहरा व ओस';
    todayLead = 'आज सुबह हल्का कोहरा या पत्तियों पर ज्यादा ओस रह सकती है, जबकि धूप निकलने के बाद दिन का मौसम साफ हो जाएगा।';
  } else if (maxDaySoon >= 38 || (data.feelsLike !== undefined && data.feelsLike >= 40)) {
    tone = 'heat';
    statusLabel = 'तेज धूप व गर्मी';
    todayLead = `आज दोपहर में तेज धूप और गर्मी रहने की संभावना है; दिन का तापमान ${maxDaySoon}°C तक जा सकता है।`;
  } else if (maxGust24h >= 30 || data.windSpeed >= 20) {
    tone = 'wind';
    statusLabel = 'तेज हवा';
    todayLead = `आज दिन में हवा की रफ़्तार सामान्य से तेज (${data.windSpeed}–${maxGust24h} km/h) रह सकती है।`;
  } else if (maxRainProb24h >= 25 || rain24h >= 1) {
    tone = 'rain';
    statusLabel = 'हल्के बादल व बूंदाबांदी';
    todayLead = `आज बीच-बीच में हल्के बादल छा सकते हैं और कहीं-कहीं बूंदाबांदी (${maxRainProb24h}% संभावना) के संकेत हैं।`;
  }

  // 1. Morning Point
  let morningText = `सुबह हल्की ठंडक और शांत मौसम रहने की उम्मीद है, तापमान करीब ${data.minTemp}°C के आसपास रहेगा।`;
  if (hasFog && (data.visibility !== undefined && data.visibility < 1500)) {
    morningText = 'सुबह के समय घना कोहरा या धुंध छाई रह सकती है जिससे दूर तक दिखना कम रहेगा; धूप निकलने पर यह साफ हो जाएगा।';
  } else if (hasFog || hasHeavyDew) {
    morningText = `सुबह हल्की ठंडक (${data.minTemp}°C के करीब) के साथ खेतों में अच्छी ओस या हल्का कोहरा देखने को मिल सकता है।`;
  } else if (data.minTemp <= 7) {
    morningText = `सुबह कड़ाके की ठंड रहेगी और तापमान ${data.minTemp}°C के आसपास नीचे रह सकता है।`;
  } else if (data.minTemp >= 23) {
    morningText = `सुबह का तापमान करीब ${data.minTemp}°C रहेगा और हवा में हल्की गर्माहट महसूस हो सकती है।`;
  }

  // 2. Afternoon & Sunshine Point
  const dayHindiCond = getHindiCondition(data.condition, data.weatherCode);
  let afternoonText = `दिन में ${dayHindiCond} रहेगा और अधिकतम तापमान लगभग ${data.maxTemp}°C तक पहुँच सकता है।`;
  if (tone === 'rain') {
    afternoonText = `दोपहर में बादल छाए रह सकते हैं और तापमान ${data.maxTemp}°C के आसपास रहने से मौसम ठंडा-सुहावना रहेगा।`;
  } else if (data.maxTemp >= 38) {
    afternoonText = `दोपहर में कड़ी धूप और लू जैसी गर्मी रहेगी; तापमान ${data.maxTemp}°C के पार जा सकता है।`;
  } else if (data.maxTemp >= 33) {
    afternoonText = `दिन में अच्छी धूप निकलेगी और दोपहर होते-होते हल्की गर्मी (करीब ${data.maxTemp}°C) बढ़ सकती है।`;
  } else if (data.maxTemp <= 21) {
    afternoonText = `दिन में हल्की धूप के बावजूद ठंड का असर बना रहेगा और पारा ${data.maxTemp}°C के आसपास ही रहेगा।`;
  } else {
    afternoonText = `दोपहर में ${dayHindiCond} के साथ अच्छी और गुनगुनी धूप रहेगी; तापमान करीब ${data.maxTemp}°C तक रहेगा।`;
  }

  // 3. Wind & Rain Point
  const windDir = getWindDirectionHindi(data.windDirection);
  const dirPhrase = windDir !== '—' ? `${windDir} दिशा से ` : '';
  const windPart =
    maxGust24h >= 30 || data.windSpeed >= 20
      ? `${dirPhrase}तेज हवा (${data.windSpeed} से ${maxGust24h} km/h झोंकों के साथ) चलने का अनुमान है`
      : data.windSpeed >= 12
      ? `${dirPhrase}मध्यम रफ़्तार की हवा (${data.windSpeed} km/h) चलेगी`
      : `${dirPhrase}धीमी व सामान्य हवा (${data.windSpeed} km/h) चलेगी`;

  const rainPart =
    rain24h >= 8 || maxRainProb24h >= 55
      ? `, और आज बारिश की प्रबल संभावना (${maxRainProb24h}%${rain24h > 0 ? `, ~${rain24h} mm` : ''}) है।`
      : maxRainProb24h >= 20 || rain24h > 0
      ? `, और कहीं-कहीं हल्की बूंदाबांदी या छींटे पड़ सकते हैं।`
      : ', और आज बारिश होने की कोई संभावना नहीं है।';

  const windRainText = `${windPart}${rainPart}`;

  // 4. Night Point
  const tonightMin = parseTempNum(data.forecast[0]?.minTemp) ?? data.minTemp;
  let nightText = `शाम ढलने के बाद ठंडक फिर बढ़ेगी और रात में तापमान करीब ${tonightMin}°C के आसपास रहने की संभावना है।`;
  if (tonightMin <= 7) {
    nightText = `रात के समय ठंड काफी बढ़ जाएगी और तापमान गिरकर लगभग ${tonightMin}°C तक जा सकता है।`;
  } else if (tonightMin >= 23) {
    nightText = `रात के समय भी मौसम हल्का गर्म या उमस भरा रह सकता है और न्यूनतम तापमान ${tonightMin}°C के करीब रहेगा।`;
  }

  const todayPoints: WeatherSummaryPoint[] = [
    { label: 'सुबह का समय', text: morningText },
    { label: 'दोपहर व धूप', text: afternoonText },
    { label: 'हवा और बारिश', text: windRainText },
    { label: 'रात का मौसम', text: nightText },
  ];

  // Next 7 days outlook
  const forecastList = data.forecast || [];
  const rainyDays = forecastList
    .map((d, idx) => ({ d, idx }))
    .filter(({ d }) => (d.rainProb ?? 0) >= 30 || (d.rainMm ?? 0) >= 1.5);

  let weekRainText =
    'अगले 7 दिनों तक आसमान मुख्यतः साफ और मौसम सूखा रहने की संभावना है; फिलहाल बारिश के आसार नहीं दिख रहे हैं।';
  if (rainyDays.length === 1 || rainyDays.length === 2) {
    const names = rainyDays.map(({ d, idx }) => formatDayAndDate(d, idx)).join(' और ');
    weekRainText = `आने वाले 7 दिनों में ${names} को बादल छाने या हल्की बारिश/बूंदाबांदी की संभावना है; बाकी दिनों में मौसम साफ रहेगा।`;
  } else if (rainyDays.length >= 3) {
    const firstTwo = rainyDays
      .slice(0, 2)
      .map(({ d, idx }) => formatDayAndDate(d, idx))
      .join(', ');
    weekRainText = `अगले सप्ताह कई दिनों (${firstTwo} सहित कुल ${rainyDays.length} दिन) में बादल और रुक-रुक कर बारिश होने के आसार हैं।`;
  }

  const maxTemps = forecastList
    .map((d) => parseTempNum(d.maxTemp || d.temp))
    .filter((n): n is number => n !== undefined);
  const minTemps = forecastList
    .map((d) => parseTempNum(d.minTemp))
    .filter((n): n is number => n !== undefined);

  const dayLow = maxTemps.length > 0 ? Math.min(...maxTemps) : data.maxTemp;
  const dayHigh = maxTemps.length > 0 ? Math.max(...maxTemps) : data.maxTemp;
  const nightLow = minTemps.length > 0 ? Math.min(...minTemps) : data.minTemp;
  const nightHigh = minTemps.length > 0 ? Math.max(...minTemps) : data.minTemp;

  let tempTrend = 'पूरे सप्ताह तापमान लगभग एक जैसा बना रहने का अनुमान है।';
  if (minTemps.length >= 4) {
    const earlyNight = (minTemps[0] + minTemps[1]) / 2;
    const lateNight = (minTemps[minTemps.length - 2] + minTemps[minTemps.length - 1]) / 2;
    if (lateNight - earlyNight <= -2) {
      tempTrend = 'आने वाले दिनों में रात की ठंड थोड़ी और बढ़ सकती है।';
    } else if (lateNight - earlyNight >= 2) {
      tempTrend = 'हफ्ते के आखिरी दिनों में रात की ठंड थोड़ी कम हो सकती है।';
    }
  }
  if (maxTemps.length >= 4) {
    const earlyDay = (maxTemps[0] + maxTemps[1]) / 2;
    const lateDay = (maxTemps[maxTemps.length - 2] + maxTemps[maxTemps.length - 1]) / 2;
    if (lateDay - earlyDay >= 2.5) {
      tempTrend = 'आने वाले दिनों में दिन की धूप व तापमान थोड़ा बढ़ सकता है।';
    } else if (lateDay - earlyDay <= -2.5) {
      tempTrend = 'आने वाले दिनों में दिन का तापमान थोड़ा नीचे आकर मौसम और ठंडा हो सकता है।';
    }
  }

  const dayRangeStr = dayLow === dayHigh ? `${dayHigh}°C` : `${dayLow}°C से ${dayHigh}°C`;
  const nightRangeStr = nightLow === nightHigh ? `${nightLow}°C` : `${nightLow}°C से ${nightHigh}°C`;
  const weekTempText = `आने वाले सप्ताह में दिन का तापमान ${dayRangeStr} और रात का तापमान ${nightRangeStr} के बीच रहेगा; ${tempTrend}`;

  const frostyDayIdx = forecastList.findIndex((d) => {
    const m = parseTempNum(d.minTemp);
    return m !== undefined && m <= 5.5;
  });
  const windyDayIdx = forecastList.findIndex((d) => (d.windGustsMax ?? d.windSpeedMax ?? 0) >= 34);
  const foggyDayIdx = forecastList.findIndex((d) => d.weatherCode === 45 || d.weatherCode === 48);

  let weekWindFogText =
    'पूरे सप्ताह हवा की रफ़्तार सामान्य रहने और सुबह-शाम मौसम साफ रहने की संभावना है।';
  if (frostyDayIdx >= 0) {
    weekWindFogText = `${formatDayAndDate(forecastList[frostyDayIdx], frostyDayIdx)} के आसपास रात में पारा काफी नीचे जा सकता है, इसलिए सुबह-रात तेज ठंड का ध्यान रखें।`;
  } else if (windyDayIdx >= 0) {
    weekWindFogText = `${formatDayAndDate(forecastList[windyDayIdx], windyDayIdx)} के आसपास हवा सामान्य से तेज चल सकती है; बाकी दिनों में हवा शांत रहेगी।`;
  } else if (foggyDayIdx >= 0 || hasFog || hasHeavyDew) {
    weekWindFogText = 'आने वाले दिनों में सुबह के समय हल्की ओस या धुंध दिख सकती है, जबकि दिन भर हवा शांत से मध्यम रहने की उम्मीद है।';
  }

  const weekPoints: WeatherSummaryPoint[] = [
    { label: 'बारिश और आसमान', text: weekRainText },
    { label: 'ठंड व गर्मी का रुख', text: weekTempText },
    { label: 'हवा व सुबह का हाल', text: weekWindFogText },
  ];

  if (officialWarnings.length > 0) {
    weekPoints.push({
      label: 'मौसम विभाग सूचना',
      text: `${officialWarnings[0].event} से जुड़ा आधिकारिक अलर्ट सक्रिय है — बदलाव होने पर ताज़ा अपडेट जरूर देखें।`,
    });
  }

  return {
    tone,
    statusLabel,
    title: 'आज का मौसम और अगले 7 दिनों का हाल',
    todayLead,
    todayPoints,
    weekPoints,
    note: 'यह जानकारी वर्तमान मौसम अनुमान पर आधारित है; गाँव और आसपास के क्षेत्रों में तापमान, नमी व हवा की गति में हल्का स्थानीय अंतर संभव है।',
  };
}
