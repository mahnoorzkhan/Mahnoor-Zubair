import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, ShoppingBag, Sparkles, X } from 'lucide-react';
import { DrinkCustomization, MenuItem } from '../shared/types.ts';
import {
  calculateCustomizedPricePkr,
  FLAVOR_OPTIONS,
  formatPkr,
  MILK_OPTIONS,
  SIZE_OPTIONS,
  SUGAR_OPTIONS,
  TEMP_OPTIONS,
  TOPPING_OPTIONS,
} from '../lib/format.ts';
import { Drink3DViewer } from './Drink3DViewer.tsx';

interface DrinkCustomizerModalProps {
  item: MenuItem | null;
  initialCustomization?: Partial<DrinkCustomization>;
  onClose: () => void;
  onAddToCart: (item: MenuItem, customization: DrinkCustomization, quantity: number) => void;
}

export const DrinkCustomizerModal: React.FC<DrinkCustomizerModalProps> = ({
  item,
  initialCustomization,
  onClose,
  onAddToCart,
}) => {
  const [size, setSize] = useState<DrinkCustomization['size']>(
    initialCustomization?.size || 'Regular (350ml)'
  );
  const [temperature, setTemperature] = useState<DrinkCustomization['temperature']>(
    initialCustomization?.temperature || (item?.category === 'Hot Chocolate' ? 'Hot' : 'Iced')
  );
  const [sugarLevel, setSugarLevel] = useState<DrinkCustomization['sugarLevel']>(
    initialCustomization?.sugarLevel || '50% Half'
  );
  const [milk, setMilk] = useState<DrinkCustomization['milk']>(
    initialCustomization?.milk || 'Whole Dairy'
  );
  const [flavors, setFlavors] = useState<string[]>(initialCustomization?.flavors || []);
  const [toppings, setToppings] = useState<string[]>(initialCustomization?.toppings || []);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [quantity, setQuantity] = useState(1);

  if (!item) return null;

  const currentCustomization: DrinkCustomization = {
    size,
    temperature,
    sugarLevel,
    milk,
    flavors,
    toppings,
    specialInstructions,
  };

  const unitPrice = calculateCustomizedPricePkr(item.basePricePkr, currentCustomization);
  const totalPrice = unitPrice * quantity;

  const toggleArr = (arr: string[], setArr: (v: string[]) => void, label: string) => {
    setArr(arr.includes(label) ? arr.filter((x) => x !== label) : [...arr, label]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B2B2A]/45 p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="w-full max-w-4xl rounded-3xl bg-[#FFFDFE] border border-[#3B2B2A]/12 shadow-2xl overflow-hidden my-6"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] via-[#F7F1FC] to-[#FFF6EF]">
          <div>
            <p className="text-xs text-[#8C6BC8] font-semibold">
              {item.category} · {item.calories} kcal · {item.caffeineMg} mg caffeine
            </p>
            <h2 className="font-display text-xl font-bold text-[#3B2B2A]">{item.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/80 text-[#75605E]"
            aria-label="Close customizer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 max-h-[78vh] overflow-y-auto">
          {/* Left: Live Interactive 3D Drink Model + Ingredients */}
          <div className="lg:col-span-5 space-y-4">
            <div className="h-72">
              <Drink3DViewer item={item} customization={currentCustomization} />
            </div>

            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-[#FCF9FC] p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#3B2B2A] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#E85D88]" />
                <span>Craft Ingredients</span>
              </p>
              <p className="text-[#75605E] leading-relaxed">{item.ingredients.join(' · ')}</p>
              <p className="text-[#75605E] pt-1">
                Allergens: {item.allergens.length > 0 ? item.allergens.join(', ') : 'None'} · Sugar:{' '}
                {item.sugarGrams}g · Protein: {item.proteinGrams}g
              </p>
            </div>
          </div>

          {/* Right: Customizations */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Cup Size</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSize(opt.label)}
                    className={`px-3 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                      size === opt.label
                        ? 'border-[#E85D88] bg-[#FFF5F9] text-[#3B2B2A] font-semibold'
                        : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                    }`}
                  >
                    <p>{opt.label}</p>
                    <p className="font-mono text-[11px] text-[#E85D88] mt-0.5 tabular-nums">
                      {opt.deltaPkr > 0 ? `+${formatPkr(opt.deltaPkr)}` : 'Included'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Temperature</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {TEMP_OPTIONS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTemperature(t)}
                      className={`py-2 px-3 rounded-xl border text-xs transition-colors ${
                        temperature === t
                          ? 'border-[#8C6BC8] bg-[#F5F0FC] text-[#3B2B2A] font-semibold'
                          : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Sugar Level</p>
                <select
                  value={sugarLevel}
                  onChange={(e) => setSugarLevel(e.target.value as DrinkCustomization['sugarLevel'])}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 bg-white px-3 py-2.5 text-xs font-medium text-[#3B2B2A]"
                >
                  {SUGAR_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Milk Base</p>
              <div className="flex flex-wrap gap-2">
                {MILK_OPTIONS.map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => setMilk(m.label)}
                    className={`px-3 py-2 rounded-xl border text-xs transition-colors ${
                      milk === m.label
                        ? 'border-[#E85D88] bg-[#FFF5F9] text-[#3B2B2A] font-semibold'
                        : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                    }`}
                  >
                    {m.label} {m.deltaPkr > 0 ? `(+${formatPkr(m.deltaPkr)})` : ''}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Botanical & Dessert Flavors (+PKR 90 each)</p>
              <div className="flex flex-wrap gap-2">
                {FLAVOR_OPTIONS.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => toggleArr(flavors, setFlavors, f.label)}
                    className={`px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                      flavors.includes(f.label)
                        ? 'border-[#8C6BC8] bg-[#F5F0FC] text-[#5B21B6] font-semibold'
                        : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#3B2B2A] mb-2">Cloud Toppings & Boba</p>
              <div className="flex flex-wrap gap-2">
                {TOPPING_OPTIONS.map((top) => (
                  <button
                    key={top.label}
                    type="button"
                    onClick={() => toggleArr(toppings, setToppings, top.label)}
                    className={`px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                      toppings.includes(top.label)
                        ? 'border-[#E85D88] bg-[#FFF5F9] text-[#9D174D] font-semibold'
                        : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                    }`}
                  >
                    {top.label} (+{formatPkr(top.deltaPkr)})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <input
                type="text"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="Optional barista note (e.g. extra rose petals, less ice)..."
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-xs"
              />
            </div>

            {/* Live Price & Add to Cart Bar */}
            <div className="pt-3 border-t border-[#3B2B2A]/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-xl border border-[#3B2B2A]/15 font-bold text-[#3B2B2A]"
                >
                  -
                </button>
                <span className="w-8 text-center font-mono font-bold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(12, q + 1))}
                  className="w-9 h-9 rounded-xl border border-[#3B2B2A]/15 font-bold text-[#3B2B2A]"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddToCart(item, currentCustomization, quantity);
                  onClose();
                }}
                className="flex-1 sm:flex-none px-6 py-3 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors tabular-nums"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Bag · {formatPkr(totalPrice)}</span>
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
