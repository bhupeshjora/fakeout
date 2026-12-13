export const COUNTRIES: { code: string; name: string }[] = [
  { code: 'US', name: 'United States' }, { code: 'BR', name: 'Brazil' }, { code: 'KR', name: 'South Korea' },
  { code: 'JP', name: 'Japan' }, { code: 'GB', name: 'United Kingdom' }, { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' }, { code: 'IN', name: 'India' }, { code: 'MX', name: 'Mexico' },
  { code: 'CA', name: 'Canada' }, { code: 'AU', name: 'Australia' }, { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' }, { code: 'NG', name: 'Nigeria' }, { code: 'ZA', name: 'South Africa' },
  { code: 'SE', name: 'Sweden' }, { code: 'NL', name: 'Netherlands' }, { code: 'PL', name: 'Poland' },
  { code: 'AR', name: 'Argentina' }, { code: 'CL', name: 'Chile' }, { code: 'PT', name: 'Portugal' },
  { code: 'IE', name: 'Ireland' }, { code: 'NZ', name: 'New Zealand' }, { code: 'SG', name: 'Singapore' },
  { code: 'PH', name: 'Philippines' }, { code: 'ID', name: 'Indonesia' }, { code: 'TH', name: 'Thailand' },
  { code: 'VN', name: 'Vietnam' }, { code: 'TR', name: 'Turkey' }, { code: 'EG', name: 'Egypt' },
  { code: 'SA', name: 'Saudi Arabia' }, { code: 'AE', name: 'United Arab Emirates' }, { code: 'CN', name: 'China' },
  { code: 'TW', name: 'Taiwan' }, { code: 'HK', name: 'Hong Kong' }, { code: 'RU', name: 'Russia' },
  { code: 'UA', name: 'Ukraine' }, { code: 'KE', name: 'Kenya' }, { code: 'GH', name: 'Ghana' },
  { code: 'CO', name: 'Colombia' }, { code: 'PE', name: 'Peru' }, { code: 'GR', name: 'Greece' },
  { code: 'NO', name: 'Norway' }, { code: 'FI', name: 'Finland' }, { code: 'DK', name: 'Denmark' },
  { code: 'CH', name: 'Switzerland' }, { code: 'AT', name: 'Austria' }, { code: 'BE', name: 'Belgium' },
  { code: 'CZ', name: 'Czechia' }, { code: 'RO', name: 'Romania' }, { code: 'HU', name: 'Hungary' },
  { code: 'IL', name: 'Israel' }, { code: 'PK', name: 'Pakistan' }, { code: 'BD', name: 'Bangladesh' },
  { code: 'MY', name: 'Malaysia' }, { code: 'MA', name: 'Morocco' },
];

const LANG_COUNTRY: Record<string, string> = {
  en: 'US', pt: 'BR', ko: 'KR', ja: 'JP', zh: 'CN', es: 'ES', fr: 'FR', de: 'DE',
  hi: 'IN', ru: 'RU', ar: 'SA', it: 'IT', nl: 'NL', pl: 'PL', tr: 'TR', vi: 'VN',
  th: 'TH', id: 'ID', sv: 'SE',
};

export function flagEmoji(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}

export function flagFromLocale(language = navigator.language || 'en-US'): string {
  const parts = language.split('-');
  if (parts[1] && /^[A-Za-z]{2}$/.test(parts[1])) return parts[1].toUpperCase();
  return LANG_COUNTRY[parts[0]?.toLowerCase()] || 'US';
}

export function countryName(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.name || code;
}
