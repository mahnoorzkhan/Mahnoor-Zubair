import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Box,
  ChefHat,
  Coffee,
  GripVertical,
  Headphones,
  LogOut,
  Menu as MenuIcon,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  CustomerReview,
  DrinkCategory,
  DrinkCustomization,
  MenuItem,
  OrderRecord,
  ROLE_LABELS,
  UserAccount,
} from './shared/types.ts';
import { apiFetch, formatPkr } from './lib/format.ts';
import { BaristaMood, RobotBarista3D } from './components/RobotBarista3D.tsx';
import { DrinkVisual } from './components/DrinkArt.tsx';
import { DrinkCustomizerModal } from './components/DrinkCustomizerModal.tsx';
import { CartDrawer, CartEntry } from './components/CartDrawer.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BaristaStudio } from './components/BaristaStudio.tsx';
import { CustomerPortal } from './components/CustomerPortal.tsx';
import { RiderPortal } from './components/RiderPortal.tsx';
import { BusinessDashboard } from './components/BusinessDashboard.tsx';

type AppTab = 'storefront' | 'dashboard' | 'portal';
type AuthTab = 'customer_login' | 'customer_register' | 'owner_staff' | 'demo_roles';

const CATEGORIES: Array<'All' | DrinkCategory> = [
  'All',
  'Signature Lattes',
  'Coffee & Espresso',
  'Hot Chocolate',
  'Milkshakes',
  'Iced Refreshers',
];

const DEFAULT_ZONES = [
  'Clifton & Defence (DHA)',
  'Gulshan-e-Iqbal',
  'PECHS & Bahadurabad',
  'North Nazimabad',
  'Saddar & I.I. Chundrigar',
  'Gulberg & Model Town (Lahore Hub Relay)',
];

export default function App() {
  // Primary Top-Level View Tabs
  const [activeView, setActiveView] = useState<AppTab>('storefront');

  // Core Data State
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<string[]>(DEFAULT_ZONES);
  const [ownerClaimed, setOwnerClaimed] = useState(false);
  const [tollFreeNumber, setTollFreeNumber] = useState('[INSERT VERIFIED TOLL-FREE NUMBER]');
  const [activePromos, setActivePromos] = useState<
    Array<{ id: string; name: string; promoCode: string; discountPct: number; minOrderPkr: number }>
  >([]);
  const [publicReviews, setPublicReviews] = useState<CustomerReview[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(true);

  // Auth State (stored purely in memory)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);

  // Interactive UI State
  const [selectedCategory, setSelectedCategory] = useState<'All' | DrinkCategory>('All');
  const [menuLayout, setMenuLayout] = useState<'cards' | 'board'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [initialCustom, setInitialCustom] = useState<Partial<DrinkCustomization> | undefined>(undefined);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<AuthTab>('customer_login');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Hero Moveable Constraints Ref
  const heroDragAreaRef = useRef<HTMLDivElement | null>(null);

  // Barista Interactive State
  const [baristaMood, setBaristaMood] = useState<BaristaMood>('idle');
  const [baristaSpeech, setBaristaSpeech] = useState<string>(
    'Annyeong! Drag to spin me 360°, tap my tablet, or chat below to place your custom PKR drink order.'
  );

  // WebSocket Live Signal
  const [liveSignal, setLiveSignal] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const openAuthModal = useCallback((tab: AuthTab = 'customer_login') => {
    setAuthInitialTab(tab);
    setAuthOpen(true);
  }, []);

  // Load initial public catalog, meta, campaigns, reviews
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [metaRes, menuRes, cmpRes, revRes] = await Promise.all([
          apiFetch<{
            ownerClaimed: boolean;
            deliveryZones: Record<string, unknown>;
            tollFreePlaceholder: string;
          }>('/api/meta'),
          apiFetch<{ menu: MenuItem[] }>('/api/menu'),
          apiFetch<{
            campaigns: Array<{
              id: string;
              name: string;
              promoCode: string;
              discountPct: number;
              minOrderPkr: number;
            }>;
          }>('/api/campaigns/active'),
          apiFetch<{ reviews: CustomerReview[] }>('/api/reviews/public'),
        ]);
        if (cancelled) return;
        setOwnerClaimed(Boolean(metaRes.ownerClaimed));
        if (metaRes.deliveryZones && typeof metaRes.deliveryZones === 'object') {
          setDeliveryZones(Object.keys(metaRes.deliveryZones));
        }
        if (metaRes.tollFreePlaceholder) {
          setTollFreeNumber(metaRes.tollFreePlaceholder);
        }
        setMenu(menuRes.menu || []);
        setActivePromos(cmpRes.campaigns || []);
        setPublicReviews(revRes.reviews || []);
      } catch {
        // Fallback gracefully if backend restarts momentarily
      } finally {
        if (!cancelled) setLoadingMenu(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load customer orders when authenticated as customer
  const loadMyOrders = useCallback(async (authToken: string) => {
    try {
      const res = await apiFetch<{ orders: OrderRecord[] }>('/api/orders/mine', {}, authToken);
      setMyOrders(res.orders || []);
    } catch {
      // Ignore if non-customer role
    }
  }, []);

  useEffect(() => {
    if (token && user?.role === 'customer') {
      loadMyOrders(token);
    } else {
      setMyOrders([]);
    }
  }, [token, user?.role, loadMyOrders]);

  // Real-time WebSocket Connection
  useEffect(() => {
    let reconnectTimer: number | undefined;
    let closedByCleanup = false;

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; payload?: unknown };
          if (msg.type === 'order:created' || msg.type === 'order:updated') {
            setLiveSignal((s) => s + 1);
            const updatedOrder = msg.payload as OrderRecord | undefined;
            if (updatedOrder) {
              setMyOrders((prev) => {
                const exists = prev.some((o) => o.id === updatedOrder.id);
                if (exists) return prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
                return prev;
              });
            }
          } else if (
            msg.type === 'rider:location' ||
            msg.type === 'inventory:updated' ||
            msg.type === 'employee:updated' ||
            msg.type === 'campaign:updated'
          ) {
            setLiveSignal((s) => s + 1);
          } else if (msg.type === 'review:created') {
            setLiveSignal((s) => s + 1);
            const newRev = msg.payload as CustomerReview | undefined;
            if (newRev) {
              setPublicReviews((prev) => [newRev, ...prev].slice(0, 12));
            }
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      socket.onclose = () => {
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      const catOk = selectedCategory === 'All' || item.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.ingredients.some((i) => i.toLowerCase().includes(q)) ||
        item.dietaryTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [menu, selectedCategory, searchQuery]);

  const totalCartItems = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);

  const handleOpenCustomizer = (item: MenuItem, preset?: Partial<DrinkCustomization>) => {
    setCustomizingItem(item);
    setInitialCustom(preset);
    setBaristaMood('taking_order');
    setBaristaSpeech(`Ooh, great pick! Customize your ${item.name} and watch the price update in PKR.`);
  };

  const handleAddToCart = (item: MenuItem, customization: DrinkCustomization, quantity: number) => {
    const entry: CartEntry = {
      id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      item,
      customization,
      quantity,
    };
    setCart((prev) => [...prev, entry]);
    setBaristaMood('happy');
    setBaristaSpeech(`Added ${quantity}x ${item.name} to your Drink Bag! Ready for Cloud Dispatch.`);
    showToast(`Added ${item.name} to your Drink Bag`);
  };

  const handleQuickAdd = (item: MenuItem) => {
    const defaultCustom: DrinkCustomization = {
      size: 'Regular (350ml)',
      temperature: item.category === 'Hot Chocolate' ? 'Hot' : 'Iced',
      sugarLevel: '50% Half',
      milk: 'Whole Dairy',
      flavors: [],
      toppings: [],
    };
    handleAddToCart(item, defaultCustom, 1);
  };

  const handleAuthenticated = (newToken: string, newUser: UserAccount, demo = false) => {
    setToken(newToken);
    setUser(newUser);
    setIsDemoSession(demo);
    if (newUser.role === 'owner') {
      setOwnerClaimed(true);
    }
    showToast(`Signed in as ${newUser.name} (${ROLE_LABELS[newUser.role]})`);
    setActiveView('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = () => {
    setToken(null);
    setUser(null);
    setIsDemoSession(false);
    setMyOrders([]);
    showToast('Signed out of portal.');
  };

  const handleOrderPlaced = (order: OrderRecord) => {
    setMyOrders((prev) => [order, ...prev]);
    setBaristaMood('happy');
    setBaristaSpeech(`Order ${order.orderNumber} received! Our Cloud Dispatch Hub is brewing it now.`);
    showToast(`Order ${order.orderNumber} confirmed! Earn ${order.loyaltyPointsEarned} loyalty pts.`);
    if (token) {
      apiFetch<{ user: UserAccount }>('/api/auth/me', {}, token)
        .then((res) => setUser(res.user))
        .catch(() => {});
    }
    setActiveView('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateTab = (tab: AppTab, sectionId?: string) => {
    setMobileMenuOpen(false);
    setActiveView(tab);
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFD] text-[#3B2B2A] flex flex-col">
      {/* STRICT 3-ZONE HEADER */}
      <header className="sticky top-0 z-40 border-b border-[#3B2B2A]/10 bg-white/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Moveable Gulp & Giggle Brand Wordmark */}
          <motion.button
            type="button"
            onClick={() => navigateTab('storefront')}
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#F9B4CD] via-[#D8B4FE] to-[#FAD3BC] flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-[#3B2B2A]" />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-[#3B2B2A] whitespace-nowrap">
              Gulp & Giggle
            </span>
          </motion.button>

          {/* Zone 2: Single-Line Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#75605E]">
            <button
              type="button"
              onClick={() => navigateTab('storefront')}
              className={`transition-colors whitespace-nowrap py-1 border-b-2 ${
                activeView === 'storefront'
                  ? 'border-[#E85D88] text-[#3B2B2A] font-semibold'
                  : 'border-transparent hover:text-[#E85D88]'
              }`}
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => navigateTab('dashboard')}
              className={`transition-colors whitespace-nowrap py-1 border-b-2 flex items-center gap-1.5 ${
                activeView === 'dashboard'
                  ? 'border-[#E85D88] text-[#3B2B2A] font-semibold'
                  : 'border-transparent hover:text-[#E85D88]'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-[#8C6BC8]" />
              <span>Business Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTab('portal')}
              className={`transition-colors whitespace-nowrap py-1 border-b-2 flex items-center gap-1.5 ${
                activeView === 'portal'
                  ? 'border-[#E85D88] text-[#3B2B2A] font-semibold'
                  : 'border-transparent hover:text-[#E85D88]'
              }`}
            >
              <UserCircle2 className="w-4 h-4 text-[#E85D88]" />
              <span>Portal</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTab('storefront', 'support')}
              className="hover:text-[#E85D88] transition-colors whitespace-nowrap py-1 border-b-2 border-transparent"
            >
              Support
            </button>
          </nav>

          {/* Zone 3: Account & Drink Bag CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('customer_login')}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#3B2B2A]/12 bg-white hover:border-[#E85D88] text-xs font-semibold text-[#3B2B2A] whitespace-nowrap transition-colors"
            >
              <UserCircle2 className="w-4 h-4 text-[#8C6BC8]" />
              <span>
                {user
                  ? `${user.name.split(' ')[0]} · ${ROLE_LABELS[user.role].split(' ')[0]}`
                  : 'Sign In'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-xs font-semibold whitespace-nowrap transition-colors shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bag</span>
              <span className="font-mono bg-white/20 px-1.5 py-0.5 rounded-md tabular-nums">
                {totalCartItems}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl border border-[#3B2B2A]/12 text-[#3B2B2A]"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#3B2B2A]/10 bg-white px-4 py-3 flex flex-col gap-2 text-sm font-medium">
            <button type="button" onClick={() => navigateTab('storefront')} className="text-left py-2">
              Storefront & Menu
            </button>
            <button type="button" onClick={() => navigateTab('dashboard')} className="text-left py-2">
              Business Dashboard
            </button>
            <button type="button" onClick={() => navigateTab('portal')} className="text-left py-2">
              Portal
            </button>
            <button
              type="button"
              onClick={() => navigateTab('storefront', 'support')}
              className="text-left py-2"
            >
              Support
            </button>
          </div>
        )}
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 rounded-2xl bg-[#3B2B2A] text-white px-4 py-3 text-xs font-medium shadow-xl border border-white/10">
          {toast}
        </div>
      )}

      {/* MOVEABLE FLOATING GULP & GIGGLE WIDGET */}
      <motion.div
        drag
        dragMomentum={false}
        whileDrag={{ scale: 1.05 }}
        className="hidden lg:flex fixed bottom-6 right-6 z-30 items-center gap-2 rounded-2xl border border-[#3B2B2A]/12 bg-white/95 backdrop-blur-md px-3 py-2 shadow-xl cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-4 h-4 text-[#75605E]" />
        <span className="font-display text-xs font-extrabold text-[#3B2B2A] pr-1">
          Gulp & Giggle
        </span>
        <button
          type="button"
          onClick={() => navigateTab('storefront')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
            activeView === 'storefront' ? 'bg-[#FCE7F3] text-[#9D174D]' : 'text-[#75605E] hover:bg-[#FAF5F8]'
          }`}
        >
          Shop
        </button>
        <button
          type="button"
          onClick={() => navigateTab('dashboard')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
            activeView === 'dashboard' ? 'bg-[#EDE9FE] text-[#5B21B6]' : 'text-[#75605E] hover:bg-[#FAF5F8]'
          }`}
        >
          Dashboard
        </button>
        <button
          type="button"
          onClick={() => navigateTab('portal')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
            activeView === 'portal' ? 'bg-[#3B2B2A] text-white' : 'text-[#75605E] hover:bg-[#FAF5F8]'
          }`}
        >
          Portal
        </button>
      </motion.div>

      <main id="top" className="flex-1 pb-20 md:pb-8">
        {/* ======================== TAB 1: STOREFRONT ======================== */}
        {activeView === 'storefront' && (
          <>
            {/* HERO SECTION WITH MOVEABLE GULP & GIGGLE PLAYGROUND & BIG BARISTA */}
            <section
              ref={heroDragAreaRef}
              className="relative overflow-hidden border-b border-[#3B2B2A]/8 bg-gradient-to-br from-[#FFF5F9] via-[#F9F2FE] to-[#FFF5EC]"
            >
              <motion.div
                aria-hidden="true"
                animate={{ y: [0, -14, 0], opacity: [0.45, 0.75, 0.45] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -top-20 -left-16 w-80 h-80 rounded-full bg-[#F9C6DA]/40 blur-3xl"
              />
              <motion.div
                aria-hidden="true"
                animate={{ y: [0, 16, 0], opacity: [0.4, 0.7, 0.4] }}
                transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -bottom-24 right-10 w-96 h-96 rounded-full bg-[#D8B4FE]/35 blur-3xl"
              />

              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  {/* Hero Editorial Left Column with Moveable Gulp & Giggle Interactive Medallion */}
                  <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      {/* Moveable Brand Medallion */}
                      <div className="flex flex-wrap items-center gap-3">
                        <motion.div
                          drag
                          dragConstraints={heroDragAreaRef}
                          dragElastic={0.35}
                          whileDrag={{ scale: 1.07, rotate: 3 }}
                          whileHover={{ scale: 1.03 }}
                          className="inline-flex items-center gap-2 rounded-2xl bg-white/95 border border-[#E85D88]/25 px-3.5 py-2 shadow-sm cursor-grab active:cursor-grabbing select-none"
                        >
                          <GripVertical className="w-3.5 h-3.5 text-[#E85D88]" />
                          <span className="font-display text-sm font-extrabold text-[#3B2B2A]">
                            Gulp & Giggle
                          </span>
                          <span className="text-[11px] text-[#8C6BC8] font-medium">
                            Korean-Inspired · PKR
                          </span>
                        </motion.div>

                        <motion.button
                          type="button"
                          drag
                          dragConstraints={heroDragAreaRef}
                          dragSnapToOrigin
                          whileDrag={{ scale: 1.08 }}
                          whileHover={{ y: -2 }}
                          onClick={() => navigateTab('dashboard')}
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#EDE9FE]/90 border border-[#8C6BC8]/25 px-3.5 py-2 text-xs font-semibold text-[#5B21B6] cursor-grab active:cursor-grabbing"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Live Business Dashboard →</span>
                        </motion.button>
                      </div>

                      <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06] text-[#3B2B2A]">
                        Sweet Dreams Poured in Pink, Lavender & Cloud.
                      </h1>
                      <p className="text-base text-[#75605E] leading-relaxed max-w-xl">
                        Customize signature rose cloud lattes, velvety hot chocolates, brown-sugar boba milkshakes, and sparkling refreshers crafted to your taste and delivered chilled to your door.
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' })
                          }
                          className="px-6 py-3.5 rounded-2xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold text-sm flex items-center gap-2 shadow-sm transition-colors"
                        >
                          <Coffee className="w-4 h-4" />
                          <span>Explore & Customize Drinks</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' })
                          }
                          className="px-6 py-3.5 rounded-2xl bg-white border border-[#3B2B2A]/15 hover:border-[#8C6BC8] text-[#3B2B2A] font-semibold text-sm flex items-center gap-2 transition-colors"
                        >
                          <Sparkles className="w-4 h-4 text-[#8C6BC8]" />
                          <span>Barista & AI Nutritionist</span>
                        </button>
                      </div>
                    </div>

                    {/* Moveable Editorial Spread Preview & Promo Highlight */}
                    <motion.div
                      drag
                      dragConstraints={heroDragAreaRef}
                      dragSnapToOrigin
                      whileDrag={{ scale: 1.02 }}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-3xl border border-[#3B2B2A]/10 bg-white/85 p-3.5 shadow-sm cursor-grab active:cursor-grabbing"
                    >
                      <div className="sm:col-span-5 h-32 rounded-2xl overflow-hidden bg-[#FAF2F6]">
                        <img
                          src="/src/assets/images/hero_signature_drinks_1795835291100.jpg"
                          alt="Gulp & Giggle signature Korean pastel beverage spread"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      </div>
                      <div className="sm:col-span-7 space-y-1.5 px-1">
                        <p className="text-xs font-bold text-[#E85D88]">
                          Active Offer · Use Code {activePromos[0]?.promoCode || 'UNICORN10'}
                        </p>
                        <p className="text-sm font-semibold text-[#3B2B2A]">
                          {activePromos[0]?.discountPct || 10}% off orders above{' '}
                          {formatPkr(activePromos[0]?.minOrderPkr || 1500)} + Free Courier from PKR 3,000
                        </p>
                        <p className="text-xs text-[#75605E]">
                          Pay via Cash on Delivery, Raast Wallet, or Card with live route tracking.
                        </p>
                      </div>
                    </motion.div>
                  </div>

                  {/* Hero Big Interactive Barista Right Column */}
                  <div className="lg:col-span-6 flex">
                    <RobotBarista3D
                      mood={baristaMood}
                      speechText={baristaSpeech}
                      onBaristaClick={() => {
                        setBaristaMood('taking_order');
                        setBaristaSpeech(
                          'Taking your order! Tap any drink below to customize it or ask me for suggestions.'
                        );
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* INTERACTIVE GENERAL MENU & CUSTOMIZED ORDERS */}
            <section id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#E85D88]">
                    General Menu & Custom Drink Atelier
                  </p>
                  <h2 className="font-display text-3xl font-extrabold text-[#3B2B2A] mt-1">
                    General Menu Products & Customised Orders
                  </h2>
                  <p className="text-sm text-[#75605E] mt-1">
                    Order any ready-to-pour signature beverage straight from our General Menu or tailor size, milk, sugar level, botanical flavors, and cloud toppings.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex rounded-xl bg-[#FAF5F8] p-1 border border-[#3B2B2A]/10 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setMenuLayout('cards')}
                      className={`px-3 py-1.5 rounded-lg transition-colors ${
                        menuLayout === 'cards' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E]'
                      }`}
                    >
                      Visual Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuLayout('board')}
                      className={`px-3 py-1.5 rounded-lg transition-colors ${
                        menuLayout === 'board' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E]'
                      }`}
                    >
                      General Menu Board
                    </button>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#75605E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search drinks, oat milk, boba..."
                      className="w-full rounded-2xl border border-[#3B2B2A]/15 bg-white pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-[#E85D88]"
                    />
                  </div>
                </div>
              </div>

              {/* Build a Customised Order Highlight Banner */}
              {menu.length > 0 && (
                <div className="rounded-3xl border border-[#E85D88]/20 bg-gradient-to-r from-[#FFF5F9] via-[#FAF3FE] to-[#FFF6EF] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#8C6BC8]">
                      Customised Drink Builder
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                      Want to Craft Your Own Signature Cup?
                    </h3>
                    <p className="text-xs text-[#75605E]">
                      Choose Regular (350ml), Large (500ml) or Cloud Bottle (750ml), milk base (Dairy, Oat, Almond, Soy, Lactose-Free), 0–100% sugar, flavors & toppings with instant PKR calculation.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenCustomizer(filteredMenu[0] || menu[0])}
                    className="px-5 py-3 rounded-2xl bg-[#3B2B2A] hover:bg-[#241918] text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-[#F9B4CD]" />
                    <span>Create Customised Order</span>
                  </button>
                </div>
              )}

              {/* Category Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedCategory === cat
                        ? 'bg-[#3B2B2A] text-white'
                        : 'bg-[#FAF5F8] text-[#75605E] hover:text-[#3B2B2A] border border-[#3B2B2A]/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {loadingMenu ? (
                <div className="py-12 text-center text-sm text-[#75605E]">
                  Brewing menu catalog from database...
                </div>
              ) : menuLayout === 'board' ? (
                /* General Menu Board View */
                <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white overflow-x-auto shadow-sm">
                  <table className="w-full text-left text-xs min-w-[740px]">
                    <thead>
                      <tr className="border-b border-[#3B2B2A]/10 bg-[#FCF9FC] text-[#75605E]">
                        <th className="py-3.5 px-5">General Menu Beverage</th>
                        <th className="py-3.5 px-3">Category</th>
                        <th className="py-3.5 px-3">Nutrition</th>
                        <th className="py-3.5 px-3 text-right">Standard Price</th>
                        <th className="py-3.5 px-5 text-right">Order Options</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMenu.map((item) => (
                        <tr key={item.id} className="border-b border-[#3B2B2A]/8 hover:bg-[#FFF9FC]">
                          <td className="py-3.5 px-5">
                            <p className="font-display text-sm font-bold text-[#3B2B2A]">{item.name}</p>
                            <p className="text-[11px] text-[#75605E] mt-0.5">{item.subtitle}</p>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-[#8C6BC8]">{item.category}</td>
                          <td className="py-3.5 px-3 text-[#75605E] tabular-nums">
                            {item.calories} kcal · {item.sugarGrams}g sugar · {item.caffeineMg}mg caffeine
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-[#E85D88] tabular-nums whitespace-nowrap">
                            {formatPkr(item.basePricePkr)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuickAdd(item)}
                                className="px-3 py-1.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white font-semibold whitespace-nowrap"
                              >
                                Order Standard
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenCustomizer(item)}
                                className="px-3 py-1.5 rounded-xl border border-[#3B2B2A]/15 hover:border-[#E85D88] text-[#3B2B2A] font-semibold whitespace-nowrap"
                              >
                                Customize
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
                  style={{ perspective: '1200px' }}
                >
                  {filteredMenu.map((item) => (
                    <motion.article
                      key={item.id}
                      whileHover={{ y: -6, rotateX: 2, rotateY: -2 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                      className="group rounded-3xl border border-[#3B2B2A]/10 bg-white overflow-hidden shadow-sm hover:shadow-xl transition-shadow flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative h-56 overflow-hidden">
                          <DrinkVisual item={item} className="w-full h-full" />
                          <button
                            type="button"
                            onClick={() => handleOpenCustomizer(item)}
                            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-white/95 border border-[#3B2B2A]/12 text-[11px] font-semibold text-[#3B2B2A] shadow-sm hover:border-[#E85D88] flex items-center gap-1"
                          >
                            <Box className="w-3.5 h-3.5 text-[#8C6BC8]" />
                            <span>Preview</span>
                          </button>
                        </div>

                        <div className="p-5 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-semibold text-[#8C6BC8]">{item.category}</p>
                              <h3 className="font-display text-lg font-bold text-[#3B2B2A] leading-snug">
                                {item.name}
                              </h3>
                            </div>
                            <span className="font-mono text-base font-bold text-[#E85D88] tabular-nums whitespace-nowrap">
                              {formatPkr(item.basePricePkr)}
                            </span>
                          </div>

                          <p className="text-xs text-[#75605E] leading-relaxed line-clamp-2">
                            {item.description}
                          </p>

                          <p className="text-[11px] text-[#75605E] pt-1">
                            {item.calories} kcal · {item.sugarGrams}g sugar · {item.caffeineMg}mg caffeine
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenCustomizer(item)}
                          className="flex-1 py-2.5 px-3 rounded-xl border border-[#3B2B2A]/15 hover:border-[#E85D88] text-xs font-semibold text-[#3B2B2A] transition-colors whitespace-nowrap"
                        >
                          Customize Order
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(item)}
                          className="py-2.5 px-4 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Order Standard</span>
                        </button>
                      </div>
                    </motion.article>
                  ))}
                </div>
              )}
            </section>

            {/* AI ROBOT BARISTA & AI NUTRITIONIST STUDIO */}
            <section id="studio" className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
              <BaristaStudio
                menu={menu}
                dietaryProfile={user?.dietaryProfile}
                onMoodChange={(mood, speech) => {
                  setBaristaMood(mood);
                  setBaristaSpeech(speech);
                }}
                onApplySuggestedDrink={(item, custom) => handleOpenCustomizer(item, custom)}
              />
            </section>

            {/* COMMUNITY REVIEWS & DEDICATED SUPPORT */}
            <section id="support" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold text-[#3B2B2A]">
                  Customer Reviews & Community Suggestions
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {publicReviews.slice(0, 3).map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#8C6BC8]">{rev.drinkName}</span>
                        <span className="flex items-center gap-1 text-xs font-mono font-bold text-[#E85D88]">
                          <Star className="w-3.5 h-3.5 fill-[#E85D88]" />
                          {rev.rating}.0
                        </span>
                      </div>
                      <p className="text-sm text-[#3B2B2A] leading-relaxed">“{rev.comment}”</p>
                      <p className="text-xs text-[#75605E]">— {rev.customerName}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] via-[#FAF3FE] to-[#FFF6EF] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8C6BC8]">
                    <Headphones className="w-4 h-4" />
                    <span>Dedicated Cloud Beverage Care</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#3B2B2A]">
                    Customer Service & Order Care
                  </h3>
                  <p className="text-sm text-[#75605E] leading-relaxed">
                    Gulp & Giggle delivers chilled artisanal beverages directly from our temperature-controlled Cloud Dispatch Hubs straight to your doorstep.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#3B2B2A]/12 bg-white px-5 py-4 shrink-0 w-full md:w-auto">
                  <p className="text-xs font-medium text-[#75605E]">Dedicated Toll-Free Support</p>
                  <p className="font-mono text-base sm:text-lg font-bold text-[#E85D88] mt-1">
                    {tollFreeNumber}
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ======================== TAB 2: BUSINESS DASHBOARD ======================== */}
        {activeView === 'dashboard' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
            <BusinessDashboard
              token={token}
              userRole={user?.role}
              userName={user?.name}
              isDemoSession={isDemoSession}
              liveSignal={liveSignal}
              onRequestAuth={() => openAuthModal('demo_roles')}
            />
          </section>
        )}

        {/* ======================== TAB 3: DEDICATED PORTAL TAB ======================== */}
        {activeView === 'portal' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF7FA] via-[#FBF7FE] to-[#FFF8F2] p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#8C6BC8]">
                  Role-Based Access & Account Workspace
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#3B2B2A] mt-1">
                  {user
                    ? `${ROLE_LABELS[user.role]} Portal · ${user.name}`
                    : 'Gulp & Giggle Portal'}
                </h1>
                <p className="text-xs text-[#75605E] mt-1">
                  {user
                    ? isDemoSession
                      ? 'Active in Demo Mode with live database persistence.'
                      : 'Authenticated secure portal session.'
                    : 'Choose Customer Sign In, New Account Registration, Owner Portal, or Demo Mode across all 10 roles.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('demo_roles')}
                  className="px-4 py-2.5 rounded-xl bg-[#3B2B2A] hover:bg-[#241918] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{user ? 'Switch Role / Account' : 'Sign In / 10-Role Demo Mode'}</span>
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="px-4 py-2.5 rounded-xl border border-[#3B2B2A]/15 bg-white text-xs font-semibold text-[#75605E] hover:text-[#3B2B2A] flex items-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>

            {!user || !token ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-6 space-y-4">
                  <UserCircle2 className="w-8 h-8 text-[#E85D88]" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#3B2B2A]">Customer Portal</h2>
                    <p className="text-xs text-[#75605E] leading-relaxed mt-1.5">
                      Register with age & dietary preferences, track live Cloud Dispatch routes, redeem loyalty points, request cancellations, and submit reviews.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openAuthModal('customer_login')}
                      className="px-4 py-2 rounded-xl bg-[#E85D88] text-white text-xs font-semibold"
                    >
                      Customer Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => openAuthModal('customer_register')}
                      className="px-4 py-2 rounded-xl border border-[#3B2B2A]/15 text-xs font-semibold text-[#3B2B2A]"
                    >
                      Register
                    </button>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-6 space-y-4">
                  <Truck className="w-8 h-8 text-[#8C6BC8]" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#3B2B2A]">Delivery Rider Portal</h2>
                    <p className="text-xs text-[#75605E] leading-relaxed mt-1.5">
                      Manage active beverage drops, toggle live GPS location sharing, monitor ETAs, and confirm chilled delivery completion.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal('demo_roles')}
                    className="px-4 py-2 rounded-xl bg-[#8C6BC8] text-white text-xs font-semibold"
                  >
                    Open Rider Console
                  </button>
                </div>

                <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-6 space-y-4">
                  <ChefHat className="w-8 h-8 text-[#3B2B2A]" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#3B2B2A]">
                      Owner & Management Portals
                    </h2>
                    <p className="text-xs text-[#75605E] leading-relaxed mt-1.5">
                      Access Owner, General Manager, HR, Finance, Operations, Marketing, Supervisor & Employee workspaces with full edit controls.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openAuthModal('owner_staff')}
                      className="px-4 py-2 rounded-xl bg-[#3B2B2A] text-white text-xs font-semibold"
                    >
                      {ownerClaimed ? 'Owner Sign In' : 'Setup Owner Portal'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openAuthModal('demo_roles')}
                      className="px-4 py-2 rounded-xl border border-[#3B2B2A]/15 text-xs font-semibold text-[#3B2B2A]"
                    >
                      10-Role Demo
                    </button>
                  </div>
                </div>
              </div>
            ) : user.role === 'customer' ? (
              <CustomerPortal
                user={user}
                token={token}
                orders={myOrders}
                menu={menu}
                deliveryZones={deliveryZones}
                onProfileUpdated={(updated) => setUser(updated)}
                onOrderUpdated={(updatedOrder) =>
                  setMyOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)))
                }
                onReviewSubmitted={(rev) => {
                  setPublicReviews((prev) => [rev, ...prev].slice(0, 12));
                  setLiveSignal((s) => s + 1);
                }}
              />
            ) : user.role === 'rider' ? (
              <RiderPortal token={token} userId={user.id} userName={user.name} />
            ) : (
              <BusinessDashboard
                token={token}
                userRole={user.role}
                userName={user.name}
                isDemoSession={isDemoSession}
                liveSignal={liveSignal}
              />
            )}
          </section>
        )}
      </main>

      {/* CLEAN FOOTER */}
      <footer className="border-t border-[#3B2B2A]/10 bg-[#FCF9FB] py-8 pb-24 md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#75605E]">
          <p className="font-semibold text-[#3B2B2A]">
            Gulp & Giggle · Korean-Inspired Beverage Atelier (PKR)
          </p>
          <p>Toll-Free Customer Care: {tollFreeNumber}</p>
        </div>
      </footer>

      {/* COMPACT MOBILE BOTTOM THUMB BAR (<= 15% viewport height, 44px targets) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#3B2B2A]/10 bg-white/95 backdrop-blur-md px-3 py-1.5 flex items-center justify-around">
        <button
          type="button"
          onClick={() => navigateTab('storefront')}
          className={`min-h-[44px] px-3 flex flex-col items-center justify-center text-[11px] font-medium ${
            activeView === 'storefront' ? 'text-[#E85D88]' : 'text-[#3B2B2A]'
          }`}
        >
          <Coffee className="w-4 h-4" />
          <span>Shop</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTab('dashboard')}
          className={`min-h-[44px] px-3 flex flex-col items-center justify-center text-[11px] font-medium ${
            activeView === 'dashboard' ? 'text-[#8C6BC8]' : 'text-[#3B2B2A]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTab('portal')}
          className={`min-h-[44px] px-3 flex flex-col items-center justify-center text-[11px] font-medium ${
            activeView === 'portal' ? 'text-[#E85D88]' : 'text-[#3B2B2A]'
          }`}
        >
          <UserCircle2 className="w-4 h-4" />
          <span>Portal</span>
        </button>
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="min-h-[44px] px-3 flex flex-col items-center justify-center text-[11px] font-semibold text-[#E85D88]"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Bag ({totalCartItems})</span>
        </button>
      </div>

      {/* MODALS & DRAWERS */}
      <DrinkCustomizerModal
        key={customizingItem?.id || 'closed'}
        item={customizingItem}
        initialCustomization={initialCustom}
        onClose={() => {
          setCustomizingItem(null);
          setInitialCustom(undefined);
        }}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onRemoveItem={(id) => setCart((prev) => prev.filter((c) => c.id !== id))}
        onUpdateQty={(id, delta) =>
          setCart((prev) =>
            prev
              .map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c))
              .filter((c) => c.quantity > 0)
          )
        }
        onClearCart={() => setCart([])}
        user={user}
        token={token}
        deliveryZones={deliveryZones}
        activePromos={activePromos}
        onRequireAuth={() => {
          setCartOpen(false);
          openAuthModal('customer_login');
        }}
        onOrderPlaced={handleOrderPlaced}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        ownerClaimed={ownerClaimed}
        deliveryZones={deliveryZones}
        initialTab={authInitialTab}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
