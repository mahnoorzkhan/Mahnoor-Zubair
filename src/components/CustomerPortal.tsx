import React, { useState } from 'react';
import { Award, CheckCircle2, Clock, MessageSquarePlus, PackageX, Star, User } from 'lucide-react';
import { CustomerReview, MenuItem, OrderRecord, UserAccount } from '../shared/types.ts';
import { apiFetch, formatPkr, formatShortDate } from '../lib/format.ts';
import { DeliveryRouteMap } from './DeliveryRouteMap.tsx';

interface CustomerPortalProps {
  user: UserAccount;
  token: string;
  orders: OrderRecord[];
  menu: MenuItem[];
  deliveryZones: string[];
  onProfileUpdated: (user: UserAccount) => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onReviewSubmitted: (review: CustomerReview) => void;
}

const PREF_CHOICES = ['Dairy-Free', 'Low Sugar', 'Caffeine-Free', 'Vegan', 'Oat Milk Lover', 'Keto-Friendly'];
const ALLERGY_CHOICES = ['Dairy', 'Nuts', 'Soy', 'Gluten'];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  user,
  token,
  orders,
  menu,
  deliveryZones,
  onProfileUpdated,
  onOrderUpdated,
  onReviewSubmitted,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [address, setAddress] = useState(user.address || '');
  const [cityZone, setCityZone] = useState(user.cityZone || deliveryZones[0] || 'Clifton & Defence (DHA)');
  const [age, setAge] = useState(user.dietaryProfile?.age ? String(user.dietaryProfile.age) : '');
  const [prefs, setPrefs] = useState<string[]>(user.dietaryProfile?.preferences || []);
  const [allergies, setAllergies] = useState<string[]>(user.dietaryProfile?.allergies || []);
  const [healthNotes, setHealthNotes] = useState(user.dietaryProfile?.healthNotes || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Review state
  const [reviewDrink, setReviewDrink] = useState(menu[0]?.name || 'Pink Unicorn Rose Cloud Latte');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewType, setReviewType] = useState<'review' | 'suggestion' | 'complaint'>('review');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const data = await apiFetch<{ user: UserAccount }>(
        '/api/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            phone,
            address,
            cityZone,
            dietaryProfile: {
              age: age ? Number(age) : undefined,
              preferences: prefs,
              allergies,
              healthNotes,
            },
          }),
        },
        token
      );
      onProfileUpdated(data.user);
      setProfileNotice('Profile & dietary preferences saved.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelRequest = async (orderId: string) => {
    const reason = 'Customer requested order cancellation via portal';
    try {
      const data = await apiFetch<{ order: OrderRecord }>(
        `/api/orders/${orderId}/cancel-request`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
        token
      );
      onOrderUpdated(data.order);
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Unable to request cancellation.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    setSubmittingReview(true);
    setReviewNotice(null);
    try {
      const data = await apiFetch<{ review: CustomerReview }>(
        '/api/reviews',
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: selectedOrder?.id,
            drinkName: reviewDrink,
            rating: reviewRating,
            type: reviewType,
            comment: reviewComment,
          }),
        },
        token
      );
      onReviewSubmitted(data.review);
      setReviewComment('');
      setReviewNotice('Thank you! Your feedback has been shared with our team.');
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const toggleArr = (arr: string[], setArr: (v: string[]) => void, val: string) => {
    setArr(arr.includes(val) ? arr.filter((i) => i !== val) : [...arr, val]);
  };

  return (
    <div className="space-y-8">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#75605E]">
            <span>Customer Account</span>
            <User className="w-4 h-4 text-[#E85D88]" />
          </div>
          <p className="font-display text-xl font-bold text-[#3B2B2A] mt-1">{user.name}</p>
          <p className="text-xs text-[#75605E] mt-0.5">{user.email}</p>
        </div>

        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-gradient-to-br from-[#FFF5F9] to-[#F6F1FC] p-5">
          <div className="flex items-center justify-between text-xs text-[#75605E]">
            <span>Loyalty Rewards</span>
            <Award className="w-4 h-4 text-[#8C6BC8]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
            {user.loyaltyPoints} pts
          </p>
          <p className="text-xs text-[#75605E] mt-0.5">Redeemable 1 pt = PKR 1 at checkout</p>
        </div>

        <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#75605E]">
            <span>Orders Placed</span>
            <Clock className="w-4 h-4 text-[#E85D88]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
            {orders.length}
          </p>
          <p className="text-xs text-[#75605E] mt-0.5">Live WebSocket tracking enabled</p>
        </div>
      </div>

      {/* Live Order Tracking & Route Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#3B2B2A]">Order History & Tracking</h3>
          {orders.length === 0 ? (
            <p className="text-sm text-[#75605E] py-6">
              You have no orders yet. Browse our menu to place your first Gulp & Giggle order!
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {orders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                const canCancel = ['placed', 'confirmed', 'brewing'].includes(order.status) && !order.cancellationRequested;
                return (
                  <div
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`rounded-2xl border p-4 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#E85D88] bg-[#FFF8FB]'
                        : 'border-[#3B2B2A]/10 bg-white hover:bg-[#FCF9FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#3B2B2A]">{order.orderNumber}</span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#8C6BC8]">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#75605E] mt-1">
                      {formatShortDate(order.createdAt)} · {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold text-[#3B2B2A] tabular-nums">
                        {formatPkr(order.totalPkr)}
                      </span>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCancelRequest(order.id);
                          }}
                          className="text-xs font-medium text-red-600 hover:underline flex items-center gap-1"
                        >
                          <PackageX className="w-3.5 h-3.5" />
                          <span>Request Cancellation</span>
                        </button>
                      )}
                      {order.cancellationRequested && order.status !== 'cancelled' && (
                        <span className="text-xs text-amber-700 font-medium">Cancellation Requested</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {selectedOrder ? (
            <>
              <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                      Order {selectedOrder.orderNumber} Status
                    </h3>
                    <p className="text-xs text-[#75605E]">
                      Payment: {selectedOrder.paymentMethod.replace(/_/g, ' ')} ({selectedOrder.paymentStatus})
                      {selectedOrder.delivery.riderName ? ` · Rider: ${selectedOrder.delivery.riderName}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-base font-bold text-[#E85D88] tabular-nums">
                    {formatPkr(selectedOrder.totalPkr)}
                  </span>
                </div>

                {/* Progress Steps */}
                <div className="grid grid-cols-5 gap-2 text-center text-[11px] mb-5">
                  {(['placed', 'confirmed', 'brewing', 'out_for_delivery', 'delivered'] as const).map((step, i) => {
                    const orderSteps = ['placed', 'confirmed', 'brewing', 'out_for_delivery', 'delivered'];
                    const activeIdx = orderSteps.indexOf(selectedOrder.status);
                    const done = activeIdx >= i && selectedOrder.status !== 'cancelled';
                    return (
                      <div
                        key={step}
                        className={`py-2 px-1 rounded-xl border ${
                          done
                            ? 'bg-[#FCE7F3] border-[#E85D88]/40 text-[#9D174D] font-semibold'
                            : 'bg-[#FAF7F9] border-[#3B2B2A]/10 text-[#75605E]'
                        }`}
                      >
                        {step.replace(/_/g, ' ')}
                      </div>
                    );
                  })}
                </div>

                <DeliveryRouteMap
                  delivery={selectedOrder.delivery}
                  title={`Route for ${selectedOrder.orderNumber}`}
                  heightClass="h-72"
                />
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-8 text-center text-sm text-[#75605E]">
              Select an order to inspect live delivery route tracking.
            </div>
          )}
        </div>
      </div>

      {/* Profile Editor & Reviews/Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
            Profile & Health / Dietary Preferences
          </h3>
          {profileNotice && (
            <div className="rounded-xl bg-[#ECFDF5] border border-emerald-200 px-3.5 py-2 text-xs text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileNotice}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Age (Optional)</label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Delivery Zone</label>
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
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Delivery Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-[#3B2B2A] mb-1.5">Dietary Preferences</p>
            <div className="flex flex-wrap gap-1.5">
              {PREF_CHOICES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggleArr(prefs, setPrefs, p)}
                  className={`px-3 py-1.5 rounded-lg text-xs border ${
                    prefs.includes(p)
                      ? 'bg-[#FCE7F3] border-[#E85D88] text-[#9D174D] font-medium'
                      : 'bg-white border-[#3B2B2A]/15 text-[#75605E]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#3B2B2A] mb-1.5">Allergies</p>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGY_CHOICES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleArr(allergies, setAllergies, a)}
                  className={`px-3 py-1.5 rounded-lg text-xs border ${
                    allergies.includes(a)
                      ? 'bg-[#EDE9FE] border-[#8C6BC8] text-[#5B21B6] font-medium'
                      : 'bg-white border-[#3B2B2A]/15 text-[#75605E]'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Health Notes</label>
            <input
              type="text"
              value={healthNotes}
              onChange={(e) => setHealthNotes(e.target.value)}
              className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-[#3B2B2A] hover:bg-[#241918] text-white text-sm font-semibold"
          >
            {savingProfile ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        <form onSubmit={handleSubmitReview} className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-5 h-5 text-[#E85D88]" />
            <h3 className="font-display text-lg font-bold text-[#3B2B2A]">Reviews & Drink Suggestions</h3>
          </div>
          {reviewNotice && (
            <div className="rounded-xl bg-[#ECFDF5] border border-emerald-200 px-3.5 py-2 text-xs text-emerald-800">
              {reviewNotice}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Feedback Type</label>
              <select
                value={reviewType}
                onChange={(e) => setReviewType(e.target.value as 'review' | 'suggestion' | 'complaint')}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm bg-white"
              >
                <option value="review">Drink Review</option>
                <option value="suggestion">New Drink Suggestion</option>
                <option value="complaint">Delivery / Quality Issue</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Drink / Topic</label>
              <select
                value={reviewDrink}
                onChange={(e) => setReviewDrink(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm bg-white"
              >
                {menu.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
                <option value="Menu Suggestion">Menu Suggestion</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#3B2B2A] mb-1">Rating</p>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className="p-1.5 rounded-lg hover:bg-[#FAF3F6]"
                  aria-label={`Rate ${star} stars`}
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= reviewRating ? 'fill-[#E85D88] text-[#E85D88]' : 'text-[#D6C5CE]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Your Message</label>
            <textarea
              rows={4}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share what you loved or suggest a dreamy new flavor!"
              className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submittingReview}
            className="px-5 py-2.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-sm font-semibold"
          >
            {submittingReview ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </form>
      </div>
    </div>
  );
};
