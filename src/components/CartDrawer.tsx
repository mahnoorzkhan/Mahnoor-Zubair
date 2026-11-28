import React, { useState } from 'react';
import { CreditCard, LocateFixed, ShoppingBag, Tag, Trash2, Truck, Wallet, X } from 'lucide-react';
import { DrinkCustomization, MenuItem, OrderRecord, PaymentMethod, UserAccount } from '../shared/types.ts';
import { apiFetch, calculateCustomizedPricePkr, formatPkr } from '../lib/format.ts';

export interface CartEntry {
  id: string;
  item: MenuItem;
  customization: DrinkCustomization;
  quantity: number;
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  onRemoveItem: (id: string) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onClearCart: () => void;
  user: UserAccount | null;
  token: string | null;
  deliveryZones: string[];
  activePromos: Array<{ promoCode: string; discountPct: number; minOrderPkr: number }>;
  onRequireAuth: () => void;
  onOrderPlaced: (order: OrderRecord) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onRemoveItem,
  onUpdateQty,
  onClearCart,
  user,
  token,
  deliveryZones,
  activePromos,
  onRequireAuth,
  onOrderPlaced,
}) => {
  const [cityZone, setCityZone] = useState(user?.cityZone || deliveryZones[0] || 'Clifton & Defence (DHA)');
  const [address, setAddress] = useState(user?.address || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash_on_delivery');
  const [promoCode, setPromoCode] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, entry) => {
    return sum + calculateCustomizedPricePkr(entry.item.basePricePkr, entry.customization) * entry.quantity;
  }, 0);

  const matchedPromo = activePromos.find(
    (p) => p.promoCode.toUpperCase() === promoCode.trim().toUpperCase() && subtotal >= p.minOrderPkr
  );
  const promoDiscount = matchedPromo ? Math.round((subtotal * matchedPromo.discountPct) / 100) : 0;
  const maxPointsRedeem = user && redeemPoints ? Math.min(user.loyaltyPoints, Math.floor(subtotal * 0.25)) : 0;
  const deliveryFee = subtotal >= 3000 || subtotal === 0 ? 0 : 120;
  const grandTotal = Math.max(0, subtotal - promoDiscount - maxPointsRedeem + deliveryFee);

  const detectLocation = () => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setError('Location permission denied; using selected neighborhood coordinates.');
      }
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    if (cart.length === 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ order: OrderRecord }>(
        '/api/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            items: cart.map((c) => ({
              menuItemId: c.item.id,
              quantity: c.quantity,
              customization: c.customization,
            })),
            address,
            cityZone,
            phone,
            paymentMethod,
            promoCode: matchedPromo?.promoCode,
            redeemPoints,
            customerCoordinates: coords,
          }),
        },
        token
      );
      onClearCart();
      onOrderPlaced(data.order);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#3B2B2A]/45">
      <div className="w-full max-w-lg bg-[#FFFDFE] h-full shadow-2xl flex flex-col border-l border-[#3B2B2A]/10">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] to-[#F7F1FC]">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#E85D88]" />
            <h2 className="font-display text-lg font-bold text-[#3B2B2A]">Your Drink Bag</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/80 text-[#75605E]"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {cart.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#75605E]">
              Your Gulp & Giggle bag is empty. Customize a signature drink to get started!
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.map((entry) => {
                  const unit = calculateCustomizedPricePkr(entry.item.basePricePkr, entry.customization);
                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-semibold text-sm text-[#3B2B2A]">{entry.item.name}</h4>
                          <p className="text-xs text-[#75605E] mt-0.5">
                            {entry.customization.size} · {entry.customization.temperature} ·{' '}
                            {entry.customization.milk} · {entry.customization.sugarLevel}
                          </p>
                          {(entry.customization.flavors.length > 0 || entry.customization.toppings.length > 0) && (
                            <p className="text-[11px] text-[#8C6BC8] mt-0.5">
                              {[...entry.customization.flavors, ...entry.customization.toppings].join(', ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.id)}
                          className="p-1.5 text-[#75605E] hover:text-red-600"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.id, -1)}
                            className="w-7 h-7 rounded-lg border border-[#3B2B2A]/15 text-xs font-bold"
                          >
                            -
                          </button>
                          <span className="text-xs font-mono font-semibold tabular-nums">{entry.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.id, 1)}
                            className="w-7 h-7 rounded-lg border border-[#3B2B2A]/15 text-xs font-bold"
                          >
                            +
                          </button>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#3B2B2A] tabular-nums">
                          {formatPkr(unit * entry.quantity)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4 pt-2 border-t border-[#3B2B2A]/10">
                <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                  Delivery Details (Online Cloud Dispatch)
                </h3>

                {error && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Delivery Zone *</label>
                    <select
                      value={cityZone}
                      onChange={(e) => setCityZone(e.target.value)}
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm bg-white"
                    >
                      {deliveryZones.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Contact Phone *</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#3B2B2A]">Delivery Address *</label>
                    <button
                      type="button"
                      onClick={detectLocation}
                      className="text-[11px] font-semibold text-[#8C6BC8] hover:underline flex items-center gap-1"
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>{coords ? 'GPS Pin Attached' : 'Use My GPS Pin'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat #, Street, Block / Phase"
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                </div>

                {/* Promo Code & Loyalty Points */}
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-[#75605E] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        placeholder="Promo code (try UNICORN10)"
                        className="w-full rounded-xl border border-[#3B2B2A]/15 pl-8 pr-3 py-2 text-xs uppercase"
                      />
                    </div>
                  </div>
                  {matchedPromo && (
                    <p className="text-xs text-emerald-700 font-medium">
                      Promo {matchedPromo.promoCode} applied: {matchedPromo.discountPct}% off!
                    </p>
                  )}

                  {user && user.loyaltyPoints > 0 && (
                    <label className="flex items-center justify-between rounded-xl border border-[#3B2B2A]/12 px-3 py-2 text-xs cursor-pointer bg-[#FCF8FA]">
                      <span>Redeem Loyalty Points ({user.loyaltyPoints} pts available)</span>
                      <input
                        type="checkbox"
                        checked={redeemPoints}
                        onChange={(e) => setRedeemPoints(e.target.checked)}
                        className="accent-[#E85D88]"
                      />
                    </label>
                  )}
                </div>

                {/* Payment Method */}
                <div>
                  <p className="text-xs font-medium text-[#3B2B2A] mb-2">Payment Method</p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'cash_on_delivery' as const, label: 'Cash on Delivery', icon: <Truck className="w-4 h-4" /> },
                      { id: 'online_card' as const, label: 'Online Card', icon: <CreditCard className="w-4 h-4" /> },
                      { id: 'raast_wallet' as const, label: 'Raast / Wallet', icon: <Wallet className="w-4 h-4" /> },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1 text-[11px] font-medium transition-colors ${
                          paymentMethod === pm.id
                            ? 'border-[#E85D88] bg-[#FFF5F9] text-[#3B2B2A]'
                            : 'border-[#3B2B2A]/12 bg-white text-[#75605E]'
                        }`}
                      >
                        {pm.icon}
                        <span>{pm.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 border-t border-[#3B2B2A]/10 bg-[#FCF9FC] space-y-3">
            <div className="space-y-1 text-xs text-[#75605E]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPkr(subtotal)}</span>
              </div>
              {promoDiscount + maxPointsRedeem > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discounts & Loyalty</span>
                  <span className="font-mono tabular-nums">-{formatPkr(promoDiscount + maxPointsRedeem)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Cloud Courier Fee (Free ≥ PKR 3,000)</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatPkr(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#3B2B2A] pt-1 border-t border-[#3B2B2A]/10">
                <span>Total Payable</span>
                <span className="font-mono text-[#E85D88] tabular-nums">{formatPkr(grandTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {!user
                ? 'Sign In to Place Order'
                : submitting
                ? 'Sending Order to Cloud Dispatch...'
                : `Place Order · ${formatPkr(grandTotal)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
