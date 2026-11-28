import { DrinkCustomization } from '../shared/types.ts';

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString('en-PK')}`;
}

export function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-PK', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const SIZE_OPTIONS: Array<{ label: DrinkCustomization['size']; deltaPkr: number }> = [
  { label: 'Regular (350ml)', deltaPkr: 0 },
  { label: 'Large (500ml)', deltaPkr: 160 },
  { label: 'Cloud Bottle (750ml)', deltaPkr: 320 },
];

export const TEMP_OPTIONS: DrinkCustomization['temperature'][] = ['Iced', 'Hot', 'Extra Ice', 'Warm'];

export const SUGAR_OPTIONS: DrinkCustomization['sugarLevel'][] = [
  '0% Unsweetened',
  '25% Light',
  '50% Half',
  '75% Standard',
  '100% Sweet',
];

export const MILK_OPTIONS: Array<{ label: DrinkCustomization['milk']; deltaPkr: number }> = [
  { label: 'Whole Dairy', deltaPkr: 0 },
  { label: 'Oat Milk', deltaPkr: 180 },
  { label: 'Almond Milk', deltaPkr: 160 },
  { label: 'Soy Milk', deltaPkr: 140 },
  { label: 'Lactose-Free Milk', deltaPkr: 120 },
];

export const FLAVOR_OPTIONS: Array<{ label: string; deltaPkr: number }> = [
  { label: 'Vanilla Bean', deltaPkr: 90 },
  { label: 'Rosewater', deltaPkr: 90 },
  { label: 'Lavender Honey', deltaPkr: 90 },
  { label: 'Hazelnut', deltaPkr: 90 },
  { label: 'Salted Caramel', deltaPkr: 90 },
];

export const TOPPING_OPTIONS: Array<{ label: string; deltaPkr: number }> = [
  { label: 'Pink Cloud Foam', deltaPkr: 120 },
  { label: 'Brown Sugar Boba', deltaPkr: 150 },
  { label: 'Whipped Cream', deltaPkr: 100 },
  { label: 'Crushed Pistachio', deltaPkr: 140 },
  { label: 'Marshmallow Fluff', deltaPkr: 110 },
  { label: 'Jelly Poppers', deltaPkr: 130 },
];

export function calculateCustomizedPricePkr(basePricePkr: number, custom: DrinkCustomization): number {
  let price = basePricePkr;
  const sizeOpt = SIZE_OPTIONS.find((s) => s.label === custom.size);
  if (sizeOpt) price += sizeOpt.deltaPkr;

  const milkOpt = MILK_OPTIONS.find((m) => m.label === custom.milk);
  if (milkOpt) price += milkOpt.deltaPkr;

  for (const f of custom.flavors) {
    const opt = FLAVOR_OPTIONS.find((o) => o.label === f);
    price += opt?.deltaPkr ?? 90;
  }
  for (const t of custom.toppings) {
    const opt = TOPPING_OPTIONS.find((o) => o.label === t);
    price += opt?.deltaPkr ?? 120;
  }
  return price;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
