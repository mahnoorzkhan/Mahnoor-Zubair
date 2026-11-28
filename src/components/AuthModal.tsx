import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import { ROLE_LABELS, UserAccount, UserRole } from '../shared/types.ts';
import { apiFetch } from '../lib/format.ts';

type AuthTab = 'customer_login' | 'customer_register' | 'owner_staff' | 'demo_roles';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerClaimed: boolean;
  deliveryZones: string[];
  initialTab?: AuthTab;
  onAuthenticated: (token: string, user: UserAccount, isDemo?: boolean) => void;
}

const ALL_ROLES: UserRole[] = [
  'customer',
  'owner',
  'general_manager',
  'hr_manager',
  'finance_manager',
  'operations_manager',
  'marketing_manager',
  'supervisor',
  'employee',
  'rider',
];

const DIETARY_PREF_OPTIONS = [
  'Dairy-Free',
  'Low Sugar',
  'Caffeine-Free',
  'Vegan',
  'Oat Milk Lover',
  'Keto-Friendly',
];

const ALLERGY_OPTIONS = ['Dairy', 'Nuts', 'Soy', 'Gluten'];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  ownerClaimed,
  deliveryZones,
  initialTab = 'customer_login',
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setError(null);
    }
  }, [isOpen, initialTab]);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAge, setRegAge] = useState('');
  const [regZone, setRegZone] = useState(deliveryZones[0] || 'Clifton & Defence (DHA)');
  const [regAddress, setRegAddress] = useState('');
  const [regPrefs, setRegPrefs] = useState<string[]>([]);
  const [regAllergies, setRegAllergies] = useState<string[]>([]);
  const [regHealthNotes, setRegHealthNotes] = useState('');

  // Owner claim state
  const [claimName, setClaimName] = useState('Mahnoor Zubair');
  const [claimEmail, setClaimEmail] = useState('owner@gulpgiggle.pk');
  const [claimPassword, setClaimPassword] = useState('');

  if (!isOpen) return null;

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthenticated(data.token, data.user, false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          password: regPassword,
          phone: regPhone,
          age: regAge ? Number(regAge) : undefined,
          cityZone: regZone,
          address: regAddress,
          preferences: regPrefs,
          allergies: regAllergies,
          healthNotes: regHealthNotes,
        }),
      });
      onAuthenticated(data.token, data.user, false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/claim-owner', {
        method: 'POST',
        body: JSON.stringify({ name: claimName, email: claimEmail, password: claimPassword }),
      });
      onAuthenticated(data.token, data.user, false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner setup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoRole = async (role: UserRole) => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: UserAccount; isDemoSession: boolean }>(
        '/api/auth/demo-login',
        {
          method: 'POST',
          body: JSON.stringify({ role }),
        }
      );
      onAuthenticated(data.token, data.user, true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B2B2A]/45 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl bg-[#FFFDFE] border border-[#3B2B2A]/12 shadow-2xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] via-[#F7F1FC] to-[#FFF6EF]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#3B2B2A]">Gulp & Giggle Account Portal</h2>
            <p className="text-xs text-[#75605E]">
              Secure Customer, Owner, Management & Rider Access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/80 text-[#75605E] hover:text-[#3B2B2A]"
            aria-label="Close portal login"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Portal Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#F6EFF4] rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => { setTab('customer_login'); setError(null); }}
              className={`py-2 px-3 rounded-lg transition-colors whitespace-nowrap ${
                tab === 'customer_login' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E] hover:text-[#3B2B2A]'
              }`}
            >
              Customer Sign In
            </button>
            <button
              type="button"
              onClick={() => { setTab('customer_register'); setError(null); }}
              className={`py-2 px-3 rounded-lg transition-colors whitespace-nowrap ${
                tab === 'customer_register' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E] hover:text-[#3B2B2A]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => { setTab('owner_staff'); setError(null); }}
              className={`py-2 px-3 rounded-lg transition-colors whitespace-nowrap ${
                tab === 'owner_staff' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E] hover:text-[#3B2B2A]'
              }`}
            >
              Owner Portal
            </button>
            <button
              type="button"
              onClick={() => { setTab('demo_roles'); setError(null); }}
              className={`py-2 px-3 rounded-lg transition-colors whitespace-nowrap ${
                tab === 'demo_roles' ? 'bg-white text-[#E85D88] shadow-sm' : 'text-[#75605E] hover:text-[#3B2B2A]'
              }`}
            >
              Demo Mode (10 Roles)
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto">
          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {tab === 'customer_login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#3B2B2A]/15 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E85D88]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#3B2B2A]/15 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E85D88]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In to Customer Portal'}</span>
              </button>
              <p className="text-xs text-center text-[#75605E]">
                Want to preview right away? Switch to the <button type="button" onClick={() => setTab('demo_roles')} className="text-[#E85D88] font-semibold underline">Demo Mode</button> tab.
              </p>
            </form>
          )}

          {tab === 'customer_register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Sana Tariq"
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="sana@example.com"
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Password (min 6 chars) *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Phone</label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Age (Optional)</label>
                    <input
                      type="number"
                      min={12}
                      max={110}
                      value={regAge}
                      onChange={(e) => setRegAge(e.target.value)}
                      placeholder="24"
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Delivery Zone</label>
                  <select
                    value={regZone}
                    onChange={(e) => setRegZone(e.target.value)}
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm bg-white"
                  >
                    {deliveryZones.map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Street Address</label>
                  <input
                    type="text"
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    placeholder="House / Flat, Street, Block"
                    className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#3B2B2A] mb-1.5">
                  Optional Dietary Preferences (Used by AI Health Assistant & Barista)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DIETARY_PREF_OPTIONS.map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => toggleItem(regPrefs, setRegPrefs, pref)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                        regPrefs.includes(pref)
                          ? 'bg-[#FCE7F3] border-[#E85D88] text-[#9D174D] font-medium'
                          : 'bg-white border-[#3B2B2A]/15 text-[#75605E]'
                      }`}
                    >
                      {pref}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#3B2B2A] mb-1.5">Optional Allergies</p>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGY_OPTIONS.map((allergy) => (
                    <button
                      key={allergy}
                      type="button"
                      onClick={() => toggleItem(regAllergies, setRegAllergies, allergy)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                        regAllergies.includes(allergy)
                          ? 'bg-[#EDE9FE] border-[#8C6BC8] text-[#5B21B6] font-medium'
                          : 'bg-white border-[#3B2B2A]/15 text-[#75605E]'
                      }`}
                    >
                      {allergy}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3B2B2A] mb-1">
                  Optional Health Considerations
                </label>
                <input
                  type="text"
                  value={regHealthNotes}
                  onChange={(e) => setRegHealthNotes(e.target.value)}
                  placeholder="e.g. Watching sugar intake, sensitive to strong caffeine"
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating Account...' : 'Create Customer Profile (+100 Loyalty Pts)'}</span>
              </button>
            </form>
          )}

          {tab === 'owner_staff' && (
            <div className="space-y-4">
              {!ownerClaimed ? (
                <form onSubmit={handleClaimOwner} className="space-y-4">
                  <div className="rounded-xl bg-[#FAF5FC] border border-[#8C6BC8]/25 p-3.5 text-xs text-[#3B2B2A]">
                    <p className="font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#8C6BC8]" />
                      First-Run Owner Portal Setup
                    </p>
                    <p className="mt-1 text-[#75605E]">
                      Set your secure Owner / Super Admin password once to lock and protect full business dashboards.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Owner Name</label>
                      <input
                        type="text"
                        required
                        value={claimName}
                        onChange={(e) => setClaimName(e.target.value)}
                        className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Owner Email</label>
                      <input
                        type="email"
                        required
                        value={claimEmail}
                        onChange={(e) => setClaimEmail(e.target.value)}
                        className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">
                      Create Owner Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Set a strong owner password"
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-xl bg-[#3B2B2A] hover:bg-[#261B1A] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{loading ? 'Securing Owner Portal...' : 'Claim & Enter Owner Dashboard'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="rounded-xl bg-[#FAF5F8] border border-[#3B2B2A]/10 p-3 text-xs text-[#75605E]">
                    Owner Portal is locked. Sign in with your Owner email and password, or explore in Demo Mode.
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Owner / Staff Email</label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="owner@gulpgiggle.pk"
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3B2B2A] mb-1">Password</label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-xl bg-[#3B2B2A] hover:bg-[#261B1A] text-white font-semibold text-sm transition-colors"
                  >
                    {loading ? 'Verifying...' : 'Sign In to Business Portal'}
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'demo_roles' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#FFF4EE] border border-[#F59E0B]/30 p-3.5 text-xs text-[#78350F]">
                <strong>Demo Mode Access:</strong> Select any of the 10 platform roles below to experience its dedicated portal, permissions, and live database views immediately.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ALL_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoRole(role)}
                    className="flex items-center justify-between px-4 py-3 rounded-xl border border-[#3B2B2A]/12 bg-white hover:border-[#E85D88] hover:bg-[#FFF9FC] text-left transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#3B2B2A]">{ROLE_LABELS[role]}</p>
                      <p className="text-[11px] text-[#75605E]">Demo Session · {role}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#E85D88]">Enter →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
