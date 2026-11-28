import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Briefcase,
  CheckCircle2,
  DollarSign,
  Lock,
  Megaphone,
  Package,
  RefreshCw,
  Send,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import {
  ConsumerBehaviorAnalysis,
  CustomerReview,
  DashboardKPIs,
  DemandForecast,
  EmployeeRecord,
  FinancialTransaction,
  InventoryItem,
  MarginalCostAnalysis,
  MarketingCampaign,
  OrderRecord,
  OrderStatus,
  PayrollSummary,
  ProfitAndLossSummary,
  RiderRecord,
  ROLE_LABELS,
  SupplierRecord,
  UserRole,
} from '../shared/types.ts';
import { apiFetch, formatPkr, formatShortDate } from '../lib/format.ts';
import { DeliveryRouteMap } from './DeliveryRouteMap.tsx';

interface BusinessDashboardProps {
  token?: string | null;
  userRole?: UserRole;
  userName?: string;
  isDemoSession?: boolean;
  liveSignal: number;
  onRequestAuth?: () => void;
}

type DeptTab =
  | 'executive'
  | 'finance'
  | 'hr'
  | 'consumer'
  | 'operations'
  | 'inventory'
  | 'marketing';

interface OverviewPayload {
  kpis: DashboardKPIs;
  pnl: ProfitAndLossSummary;
  marginalCost: MarginalCostAnalysis;
  consumerBehavior: ConsumerBehaviorAnalysis;
  payrollSummary: PayrollSummary;
  baselineForecast: DemandForecast;
  productRanking: Array<{ name: string; count: number; revenuePkr: number }>;
  employees: Array<Omit<EmployeeRecord, 'email'> & { email?: string }>;
  riders: RiderRecord[];
  inventory: InventoryItem[];
  suppliers?: SupplierRecord[];
  transactions?: FinancialTransaction[];
  campaigns: MarketingCampaign[];
  reviews: CustomerReview[];
  orders?: OrderRecord[];
}

const MANAGEMENT_ROLES: UserRole[] = [
  'owner',
  'general_manager',
  'hr_manager',
  'finance_manager',
  'operations_manager',
  'marketing_manager',
  'supervisor',
];

const ROLE_ALLOWED_TABS: Record<UserRole, DeptTab[]> = {
  owner: ['executive', 'finance', 'hr', 'consumer', 'operations', 'inventory', 'marketing'],
  general_manager: ['executive', 'finance', 'hr', 'consumer', 'operations', 'inventory', 'marketing'],
  operations_manager: ['executive', 'operations', 'inventory', 'consumer'],
  hr_manager: ['executive', 'hr'],
  finance_manager: ['executive', 'finance'],
  marketing_manager: ['executive', 'marketing', 'consumer'],
  supervisor: ['operations', 'hr', 'inventory'],
  employee: ['operations'],
  rider: ['operations'],
  customer: ['executive', 'finance', 'hr', 'consumer', 'inventory', 'marketing'],
};

export const BusinessDashboard: React.FC<BusinessDashboardProps> = ({
  token,
  userRole,
  userName,
  isDemoSession,
  liveSignal,
  onRequestAuth,
}) => {
  const effectiveRole: UserRole = userRole ?? 'customer';
  const hasManagerAccess = Boolean(token && userRole && MANAGEMENT_ROLES.includes(userRole));
  const hasStaffAccess = Boolean(
    token && userRole && (MANAGEMENT_ROLES.includes(userRole) || userRole === 'employee')
  );

  const allowedTabs: DeptTab[] = hasManagerAccess
    ? ROLE_ALLOWED_TABS[effectiveRole]
    : userRole === 'employee'
    ? ['operations']
    : ['executive', 'finance', 'hr', 'consumer', 'inventory', 'marketing'];

  const [activeTab, setActiveTab] = useState<DeptTab>(allowedTabs[0] || 'executive');
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [staffOrders, setStaffOrders] = useState<OrderRecord[]>([]);
  const [staffRiders, setStaffRiders] = useState<RiderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // AI Business Assistant & Demand Forecast
  const [aiQuestion, setAiQuestion] = useState(
    'Which drinks drive our highest contribution margin and how should we schedule staff next week?'
  );
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [forecast, setForecast] = useState<DemandForecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);

  // Forms state
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpEmail, setNewEmpEmail] = useState('');
  const [newEmpRole, setNewEmpRole] = useState<UserRole>('employee');
  const [newEmpSalary, setNewEmpSalary] = useState('60000');

  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Utilities & Cloud Kitchen');

  const [cmpName, setCmpName] = useState('');
  const [cmpCode, setCmpCode] = useState('');
  const [cmpDiscount, setCmpDiscount] = useState('15');
  const [cmpSpend, setCmpSpend] = useState('10000');

  const fetchAll = async () => {
    setError(null);
    try {
      if (hasManagerAccess && token) {
        const res = await apiFetch<OverviewPayload>('/api/dashboard/overview', {}, token);
        setData(res);
        setStaffOrders(res.orders || []);
        setStaffRiders(res.riders || []);
      } else if (userRole === 'employee' && token) {
        const res = await apiFetch<{ orders: OrderRecord[]; riders: RiderRecord[] }>(
          '/api/staff/orders',
          {},
          token
        );
        setStaffOrders(res.orders);
        setStaffRiders(res.riders);
      } else {
        const showcase = await apiFetch<OverviewPayload>('/api/dashboard/showcase');
        setData(showcase);
        setStaffRiders(showcase.riders || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load business dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0] || 'executive');
    }
  }, [userRole]);

  useEffect(() => {
    fetchAll();
  }, [token, userRole, liveSignal]);

  const askBusinessAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    setAiLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ answer: string }>(
        '/api/ai/business-assistant',
        {
          method: 'POST',
          body: JSON.stringify({ question: aiQuestion }),
        },
        token
      );
      setAiAnswer(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Business Assistant failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const generateForecast = async () => {
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    setForecastLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ forecast: DemandForecast }>(
        '/api/ai/forecast',
        { method: 'POST', body: JSON.stringify({}) },
        token
      );
      setForecast(res.forecast);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Forecasting failed.');
    } finally {
      setForecastLoading(false);
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    payload: { status?: OrderStatus; riderId?: string; isDelayed?: boolean }
  ) => {
    if (!hasStaffAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        `/api/staff/orders/${orderId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
        token
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order update failed.');
    }
  };

  const updateEmployee = async (empId: string, attendanceStatus: EmployeeRecord['attendanceStatus']) => {
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        `/api/hr/employees/${empId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ attendanceStatus }),
        },
        token
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HR update failed.');
    }
  };

  const addEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        '/api/hr/employees',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newEmpName,
            email: newEmpEmail,
            role: newEmpRole,
            department: newEmpRole === 'rider' ? 'Delivery' : 'Barista',
            monthlySalaryPkr: Number(newEmpSalary),
          }),
        },
        token
      );
      setNewEmpName('');
      setNewEmpEmail('');
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add employee.');
    }
  };

  const restockInventory = async (itemId: string, qty: number) => {
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        `/api/inventory/${itemId}/restock`,
        {
          method: 'POST',
          body: JSON.stringify({ quantity: qty }),
        },
        token
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restock failed.');
    }
  };

  const logExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        '/api/finance/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'logistics',
            category: txCategory,
            description: txDesc,
            amountPkr: Number(txAmount),
            direction: 'outflow',
          }),
        },
        token
      );
      setTxDesc('');
      setTxAmount('');
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Expense entry failed.');
    }
  };

  const addCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        '/api/marketing/campaigns',
        {
          method: 'POST',
          body: JSON.stringify({
            name: cmpName,
            promoCode: cmpCode,
            discountPct: Number(cmpDiscount),
            spendPkr: Number(cmpSpend),
          }),
        },
        token
      );
      setCmpName('');
      setCmpCode('');
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign creation failed.');
    }
  };

  const toggleCampaign = async (cmp: MarketingCampaign) => {
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        `/api/marketing/campaigns/${cmp.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: cmp.status === 'active' ? 'paused' : 'active' }),
        },
        token
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle campaign.');
    }
  };

  const updateReviewStatus = async (revId: string, status: CustomerReview['status']) => {
    if (!hasManagerAccess || !token) {
      onRequestAuth?.();
      return;
    }
    try {
      await apiFetch(
        `/api/consumer/reviews/${revId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
        token
      );
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update review.');
    }
  };

  const activeDeliveryOrder = useMemo(
    () => staffOrders.find((o) => o.status === 'out_for_delivery') || staffOrders[0],
    [staffOrders]
  );

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-10 text-center text-sm text-[#75605E]">
        Loading Gulp & Giggle Business Intelligence Suite...
      </div>
    );
  }

  const TAB_META: Array<{ id: DeptTab; label: string; icon: React.ReactNode }> = [
    { id: 'executive', label: 'Executive KPIs & Forecast', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'finance', label: 'Revenue, P&L, COGS & Marginal Cost', icon: <DollarSign className="w-4 h-4" /> },
    { id: 'hr', label: 'Team Performance, HR & Payroll', icon: <Users className="w-4 h-4" /> },
    { id: 'consumer', label: 'Consumer Behaviour', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'operations', label: 'Operations & Fleet', icon: <Truck className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory & Stock', icon: <Package className="w-4 h-4" /> },
    { id: 'marketing', label: 'Marketing & ROI', icon: <Megaphone className="w-4 h-4" /> },
  ];

  const kpis = data?.kpis;
  const activeForecast = forecast || data?.baselineForecast;

  return (
    <div className="space-y-6">
      {/* Top Header & Access Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] via-[#F7F1FC] to-[#FFF6EF] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#75605E]">
            <Briefcase className="w-3.5 h-3.5 text-[#E85D88]" />
            <span className="font-semibold text-[#3B2B2A]">
              {hasManagerAccess && userRole
                ? ROLE_LABELS[userRole]
                : 'Executive Intelligence Showcase'}
            </span>
            {userName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{userName}</span>
              </>
            )}
            {kpis && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {kpis.liveRecordCount} live orders / {kpis.demoRecordCount} Demo Mode sample orders
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-2xl font-bold text-[#3B2B2A] mt-1">
            Gulp & Giggle Business Dashboard
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isDemoSession || (kpis && kpis.demoRecordCount > 0)) && (
            <span className="px-3 py-1.5 rounded-xl bg-[#FFF4EE] border border-[#F59E0B]/30 text-xs font-medium text-[#92400E]">
              Includes Demo Mode Seed Records
            </span>
          )}
          {!hasManagerAccess && onRequestAuth && (
            <button
              type="button"
              onClick={onRequestAuth}
              className="px-3.5 py-2 rounded-xl bg-[#3B2B2A] text-white text-xs font-semibold hover:bg-[#241918] flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Sign In to Edit / Run AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchAll}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#3B2B2A]/12 text-xs font-semibold text-[#3B2B2A] hover:bg-[#FAF5F8] flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Live DB</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Department Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TAB_META.filter((t) => allowedTabs.includes(t.id)).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-[#3B2B2A] text-white'
                : 'bg-white border border-[#3B2B2A]/10 text-[#75605E] hover:text-[#3B2B2A]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 1. EXECUTIVE KPIs, P&L SNAPSHOT, TEAM RANKING & DEMAND FORECAST */}
      {activeTab === 'executive' && kpis && data && (
        <div className="space-y-6">
          {/* Executive KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              {
                label: 'Total Revenue',
                val: formatPkr(kpis.totalRevenuePkr),
                sub: `Daily ${formatPkr(kpis.dailyRevenuePkr)}`,
              },
              {
                label: 'Cost of Goods (COGS)',
                val: formatPkr(kpis.totalCogsPkr),
                sub: `Avg ${formatPkr(data.marginalCost.avgMarginalCostPerCupPkr)} / cup`,
              },
              {
                label: 'Gross Profit',
                val: formatPkr(kpis.grossProfitPkr),
                sub: `Gross Margin ${data.pnl.grossMarginPct}%`,
              },
              {
                label: 'Net Profit / Loss',
                val: formatPkr(kpis.netProfitPkr),
                sub: `Net Margin ${data.pnl.netMarginPct}%`,
              },
              {
                label: 'Marginal Contribution',
                val: formatPkr(data.marginalCost.avgContributionMarginPerCupPkr),
                sub: `Per cup (${data.marginalCost.totalCupsSold} sold)`,
              },
              {
                label: 'Monthly Payroll (HR)',
                val: formatPkr(data.payrollSummary.totalMonthlyPayrollPkr),
                sub: `${data.employees.length} team members`,
              },
              {
                label: 'Total Orders',
                val: String(kpis.totalOrders),
                sub: `${kpis.completedOrders} done · ${kpis.pendingOrders} active`,
              },
              {
                label: 'Avg Order Value',
                val: formatPkr(kpis.averageOrderValuePkr),
                sub: `${kpis.cancelledOrders} cancelled (${kpis.cancellationRatePct}%)`,
              },
              {
                label: 'Delivery Completion',
                val: `${kpis.deliveryCompletionRatePct}%`,
                sub: `Avg ${kpis.avgDeliveryTimeMinutes} min`,
              },
              {
                label: 'Customer Satisfaction',
                val: `${kpis.customerSatisfaction} / 5.0`,
                sub: `${data.reviews.length} verified logs`,
              },
              {
                label: 'Team Productivity',
                val: `${kpis.teamProductivityScore}%`,
                sub: `Repeat rate ${data.consumerBehavior.repeatCustomerRatePct}%`,
              },
              {
                label: 'Monthly Sales Growth',
                val: `+${kpis.monthlySalesGrowthPct}%`,
                sub: `Inventory turn ${kpis.inventoryTurnover}x`,
              },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
                <p className="text-[11px] font-medium text-[#75605E]">{kpi.label}</p>
                <p className="font-mono text-lg font-bold text-[#3B2B2A] mt-1 tabular-nums">
                  {kpi.val}
                </p>
                <p className="text-[11px] text-[#75605E] mt-1 truncate">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* Revenue Contribution + Demand Forecast Revenue Attainment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                    Revenue & Unit Margin by Signature Beverage (PKR)
                  </h3>
                  <p className="text-xs text-[#75605E]">
                    Live revenue vs marginal cost calculated from order records
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('finance')}
                  className="text-xs font-semibold text-[#E85D88] hover:underline whitespace-nowrap"
                >
                  Full P&L & Marginal Cost →
                </button>
              </div>
              <div className="space-y-3">
                {data.marginalCost.unitEconomics.slice(0, 6).map((prod) => {
                  const maxRev = Math.max(1, ...data.marginalCost.unitEconomics.map((p) => p.revenuePkr));
                  const pct = Math.round((prod.revenuePkr / maxRev) * 100);
                  return (
                    <div key={prod.menuItemId} className="space-y-1">
                      <div className="flex justify-between text-xs gap-2">
                        <span className="font-medium text-[#3B2B2A] truncate">
                          {prod.name} ({prod.unitsSold} cups · {prod.marginPct}% margin)
                        </span>
                        <span className="font-mono font-semibold text-[#3B2B2A] tabular-nums whitespace-nowrap">
                          {formatPkr(prod.revenuePkr)}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#FAF2F6] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#8C6BC8] to-[#E85D88]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Demand Forecast & Revenue Reached */}
            <div className="lg:col-span-6 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                    Demand Forecast & Revenue Reached
                  </h3>
                  <p className="text-xs text-[#75605E]">
                    Actual revenue generated vs forecasted revenue target
                  </p>
                </div>
                <button
                  type="button"
                  onClick={generateForecast}
                  disabled={forecastLoading}
                  className="px-3.5 py-2 rounded-xl bg-[#8C6BC8] hover:bg-[#7A59B5] text-white text-xs font-semibold whitespace-nowrap"
                >
                  {forecastLoading
                    ? 'Forecasting...'
                    : hasManagerAccess
                    ? 'Run Gemini AI Forecast'
                    : 'Unlock AI Forecast'}
                </button>
              </div>

              {activeForecast && (
                <div className="space-y-3 text-xs">
                  {/* Forecast Revenue Attainment Bar */}
                  {(() => {
                    const targetRev =
                      activeForecast.forecastTargetRevenuePkr || activeForecast.projectedWeeklyRevenuePkr;
                    const actualRev = activeForecast.actualRevenueGeneratedPkr ?? kpis.totalRevenuePkr;
                    const reachedPct =
                      activeForecast.forecastReachedPct ??
                      (targetRev > 0 ? Number(((actualRev / targetRev) * 100).toFixed(1)) : 0);
                    return (
                      <div className="rounded-2xl border border-[#8C6BC8]/20 bg-[#FAF5FC] p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#3B2B2A]">
                            Forecast Revenue Generated: <strong className="font-mono text-[#E85D88]">{formatPkr(actualRev)}</strong>
                          </span>
                          <span className="font-mono font-bold text-[#5B21B6] tabular-nums">
                            {reachedPct}% of {formatPkr(targetRev)} Target
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-white border border-[#3B2B2A]/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#8C6BC8] to-[#E85D88]"
                            style={{ width: `${Math.min(100, Math.max(4, reachedPct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-[#FAF5FC] p-3">
                      <p className="text-[#75605E]">Projected Orders (7d)</p>
                      <p className="font-mono text-base font-bold text-[#3B2B2A] tabular-nums">
                        {activeForecast.projectedWeeklyOrders}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FFF5F9] p-3">
                      <p className="text-[#75605E]">Next 7d Projection</p>
                      <p className="font-mono text-base font-bold text-[#E85D88] tabular-nums">
                        {formatPkr(activeForecast.projectedWeeklyRevenuePkr)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FFF6EE] p-3">
                      <p className="text-[#75605E]">Growth Trend</p>
                      <p className="font-mono text-base font-bold text-[#3B2B2A] tabular-nums">
                        +{activeForecast.growthTrendPct}%
                      </p>
                    </div>
                  </div>
                  <p className="text-[#3B2B2A] leading-relaxed">{activeForecast.executiveSummary}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#3B2B2A]/10 p-3">
                      <p className="font-semibold text-[#3B2B2A] mb-1.5">Ingredient Requirements</p>
                      {activeForecast.ingredientRequirements.slice(0, 3).map((ing, i) => (
                        <p key={i} className="text-[#75605E] py-0.5">
                          • {ing.ingredient}:{' '}
                          <strong className="text-[#3B2B2A]">{ing.requiredQty}</strong> ({ing.urgency})
                        </p>
                      ))}
                    </div>
                    <div className="rounded-xl border border-[#3B2B2A]/10 p-3">
                      <p className="font-semibold text-[#3B2B2A] mb-1.5">Staffing Needs</p>
                      {activeForecast.staffingRecommendations.slice(0, 2).map((st, i) => (
                        <p key={i} className="text-[#75605E] py-0.5">
                          • {st.shift}: {st.recommendedBaristas} baristas, {st.recommendedRiders} riders
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Team Members & KPIs Reached (Full Roster) */}
          <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                  Team Members Performance & KPIs Reached
                </h3>
                <p className="text-xs text-[#75605E]">
                  Individual order completion, accuracy vs 95% target, rating vs 4.5 target & monthly payroll
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('hr')}
                className="text-xs font-semibold text-[#E85D88] hover:underline"
              >
                Open HR & Payroll Controls →
              </button>
            </div>
            <table className="w-full text-left text-xs border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-[#3B2B2A]/12 text-[#75605E]">
                  <th className="py-2 pr-3">Rank & Team Member</th>
                  <th className="py-2 px-2">Role / Dept</th>
                  <th className="py-2 px-2 text-right">Orders Done / Taken</th>
                  <th className="py-2 px-2 text-right">Accuracy KPI (≥95%)</th>
                  <th className="py-2 px-2 text-right">Avg Handle</th>
                  <th className="py-2 px-2 text-right">Rating KPI (≥4.5)</th>
                  <th className="py-2 px-2 text-right">Monthly Salary</th>
                  <th className="py-2 pl-2 text-right">KPI Status</th>
                </tr>
              </thead>
              <tbody>
                {[...data.employees]
                  .sort((a, b) => b.ordersCompleted - a.ordersCompleted)
                  .map((emp, idx) => {
                    const hitAccuracy = emp.orderAccuracyPct >= 95;
                    const hitRating = emp.customerRating >= 4.5;
                    const kpiStatus =
                      hitAccuracy && hitRating && emp.orderAccuracyPct >= 97
                        ? 'KPI Exceeded'
                        : hitAccuracy && hitRating
                        ? 'KPI Reached'
                        : 'On Track';
                    return (
                      <tr key={emp.id} className="border-b border-[#3B2B2A]/8 hover:bg-[#FCF8FA]">
                        <td className="py-2.5 pr-3">
                          <span className="font-mono font-bold text-[#E85D88] mr-1.5">#{idx + 1}</span>
                          <span className="font-semibold text-[#3B2B2A]">{emp.name}</span>
                        </td>
                        <td className="py-2.5 px-2 text-[#75605E]">
                          {ROLE_LABELS[emp.role]} · {emp.department}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          <span className="font-semibold text-emerald-700">{emp.ordersCompleted}</span> / {emp.ordersTaken}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                          {emp.orderAccuracyPct}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {emp.avgHandlingMinutes}m
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                          ★ {emp.customerRating.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {formatPkr(emp.monthlySalaryPkr)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                              kpiStatus === 'KPI Exceeded'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : kpiStatus === 'KPI Reached'
                                ? 'bg-[#EDE9FE] text-[#5B21B6]'
                                : 'bg-[#FFF6EE] text-[#9A3412]'
                            }`}
                          >
                            {kpiStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          {/* Customer Behaviour Analysis + AI Business Assistant */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#3B2B2A]">
                    Customer Behaviour Analysis
                  </h3>
                  <p className="text-xs text-[#75605E]">
                    Ordering preferences, repeat rate ({data.consumerBehavior.repeatCustomerRatePct}%), basket size & payment splits
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('consumer')}
                  className="text-xs font-semibold text-[#E85D88] hover:underline whitespace-nowrap"
                >
                  Deep Dive →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl border border-[#3B2B2A]/10 p-3.5 space-y-2">
                  <p className="font-semibold text-[#3B2B2A]">Milk Base Choices</p>
                  {data.consumerBehavior.milkPreferences.slice(0, 3).map((m) => (
                    <div key={m.label} className="flex justify-between text-[#75605E]">
                      <span>{m.label}</span>
                      <span className="font-mono font-semibold text-[#3B2B2A] tabular-nums">{m.pct}%</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-[#3B2B2A]/10 p-3.5 space-y-2">
                  <p className="font-semibold text-[#3B2B2A]">Sugar & Temp Split</p>
                  {data.consumerBehavior.sugarPreferences.slice(0, 2).map((s) => (
                    <div key={s.label} className="flex justify-between text-[#75605E]">
                      <span>{s.label}</span>
                      <span className="font-mono font-semibold text-[#3B2B2A] tabular-nums">{s.pct}%</span>
                    </div>
                  ))}
                  {data.consumerBehavior.temperatureSplit.slice(0, 1).map((t) => (
                    <div key={t.label} className="flex justify-between text-[#8C6BC8] pt-1 border-t border-[#3B2B2A]/8">
                      <span>Top Temp: {t.label}</span>
                      <span className="font-mono font-semibold tabular-nums">{t.pct}%</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-[#3B2B2A]/10 p-3.5 space-y-2">
                  <p className="font-semibold text-[#3B2B2A]">Payment Preferences</p>
                  {data.consumerBehavior.paymentMethodSplit.map((pm) => (
                    <div key={pm.method} className="flex justify-between text-[#75605E]">
                      <span className="truncate pr-1">{pm.method}</span>
                      <span className="font-mono font-semibold text-[#E85D88] tabular-nums">{pm.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#E85D88]" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#3B2B2A]">AI Business Assistant</h3>
                  <p className="text-xs text-[#75605E]">
                    Analyzes live revenue, COGS, marginal cost, HR scorecards & inventory
                  </p>
                </div>
              </div>
              <form onSubmit={askBusinessAi} className="flex gap-2">
                <input
                  type="text"
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  className="flex-1 rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="px-4 py-2 rounded-xl bg-[#E85D88] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{aiLoading ? 'Analyzing...' : hasManagerAccess ? 'Ask AI' : 'Sign In & Ask'}</span>
                </button>
              </form>
              {aiAnswer ? (
                <div className="rounded-2xl bg-[#FCF8FA] border border-[#3B2B2A]/10 p-4 text-sm text-[#3B2B2A] whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
                  {aiAnswer}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FCF8FA] border border-[#3B2B2A]/10 p-4 text-xs text-[#75605E] leading-relaxed">
                  {hasManagerAccess
                    ? 'Ask any strategic question about margins, employee rankings, inventory reorder urgency, or marketing ROI.'
                    : 'Sign in as Owner or Manager (or select Owner in Portal Demo Mode) to query live Gemini AI executive insights.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. FINANCE: REVENUE, PROFIT & LOSS, COGS & MARGINAL COST */}
      {activeTab === 'finance' && data && kpis && (
        <div className="space-y-6">
          {/* Marginal Cost Highlight Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Avg Marginal Cost / Cup</p>
              <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
                {formatPkr(data.marginalCost.avgMarginalCostPerCupPkr)}
              </p>
              <p className="text-[11px] text-[#75605E] mt-1 tabular-nums">
                {formatPkr(data.marginalCost.avgMarginalCostPerOrderPkr)} per order avg
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Avg Marginal Revenue / Cup</p>
              <p className="font-mono text-2xl font-bold text-[#8C6BC8] mt-1 tabular-nums">
                {formatPkr(data.marginalCost.avgMarginalRevenuePerCupPkr)}
              </p>
              <p className="text-[11px] text-[#75605E] mt-1 tabular-nums">
                Across {data.marginalCost.totalCupsSold} total cups sold
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-[#FFF5F9] p-4">
              <p className="text-xs text-[#75605E]">Contribution Margin / Cup</p>
              <p className="font-mono text-2xl font-bold text-[#E85D88] mt-1 tabular-nums">
                {formatPkr(data.marginalCost.avgContributionMarginPerCupPkr)}
              </p>
              <p className="text-[11px] text-[#75605E] mt-1 tabular-nums">
                Gross Margin {data.pnl.grossMarginPct}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Net Profit (After OpEx)</p>
              <p
                className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
                  data.pnl.netProfitPkr >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatPkr(data.pnl.netProfitPkr)}
              </p>
              <p className="text-[11px] text-[#75605E] mt-1 tabular-nums">
                Net Margin {data.pnl.netMarginPct}%
              </p>
            </div>
          </div>

          {/* Profit & Loss (P&L) Statement + Drink Marginal Cost Economics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                Profit & Loss (P&L) Statement (PKR)
              </h3>
              <div className="space-y-2 text-xs">
                {[
                  { label: 'Gross Sales Revenue (Incl. Delivery)', val: data.pnl.grossRevenuePkr, tone: 'text-[#3B2B2A]' },
                  { label: 'Less: Promo Discounts & Loyalty Redeemed', val: -data.pnl.discountsAndLoyaltyPkr, tone: 'text-amber-700' },
                  { label: 'Net Recognized Revenue', val: data.pnl.netRevenuePkr, bold: true, tone: 'text-[#3B2B2A]' },
                  { label: 'Less: Cost of Goods Sold (COGS)', val: -data.pnl.totalCogsPkr, tone: 'text-red-700' },
                  { label: `Gross Profit (${data.pnl.grossMarginPct}% Margin)`, val: data.pnl.grossProfitPkr, bold: true, tone: 'text-emerald-700' },
                  { label: 'Less: Payroll Outflows', val: -data.pnl.payrollExpensePkr, tone: 'text-red-700' },
                  { label: 'Less: Marketing Spend', val: -data.pnl.marketingExpensePkr, tone: 'text-red-700' },
                  { label: 'Less: Logistics & Cloud Operations', val: -data.pnl.logisticsExpensePkr - data.pnl.otherOperatingExpensePkr, tone: 'text-red-700' },
                  { label: 'Less: Refunds', val: -data.pnl.refundsPkr, tone: 'text-red-700' },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between py-2 border-b border-[#3B2B2A]/8 ${
                      row.bold ? 'font-semibold bg-[#FCF9FC] px-2 rounded-lg' : ''
                    }`}
                  >
                    <span className="text-[#3B2B2A]">{row.label}</span>
                    <span className={`font-mono tabular-nums ${row.tone}`}>
                      {row.val < 0 ? `-${formatPkr(Math.abs(row.val))}` : formatPkr(row.val)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm font-bold">
                  <span className="text-[#3B2B2A]">Net Operating Profit ({data.pnl.netMarginPct}%)</span>
                  <span
                    className={`font-mono tabular-nums ${
                      data.pnl.netProfitPkr >= 0 ? 'text-[#E85D88]' : 'text-red-700'
                    }`}
                  >
                    {formatPkr(data.pnl.netProfitPkr)}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 overflow-x-auto">
              <h3 className="font-display text-lg font-bold text-[#3B2B2A] mb-3">
                Unit Economics: Cost of Goods Sold & Marginal Cost per Beverage
              </h3>
              <table className="w-full text-left text-xs min-w-[580px]">
                <thead>
                  <tr className="border-b border-[#3B2B2A]/12 text-[#75605E]">
                    <th className="py-2">Beverage</th>
                    <th className="py-2 text-right">Menu Price</th>
                    <th className="py-2 text-right">Marginal Cost</th>
                    <th className="py-2 text-right">Margin / Cup</th>
                    <th className="py-2 text-right">Sold</th>
                    <th className="py-2 text-right">Total COGS</th>
                  </tr>
                </thead>
                <tbody>
                  {data.marginalCost.unitEconomics.map((u) => (
                    <tr key={u.menuItemId} className="border-b border-[#3B2B2A]/8">
                      <td className="py-2.5 font-medium text-[#3B2B2A]">{u.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatPkr(u.sellingPricePkr)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-red-700">
                        {formatPkr(u.marginalCostPkr)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {formatPkr(u.contributionMarginPkr)} ({u.marginPct}%)
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{u.unitsSold}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatPkr(u.totalCogsPkr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Authenticated Cash Flow Ledger & Expense Logger */}
          {hasManagerAccess && data.transactions && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 overflow-x-auto">
                <h3 className="font-display text-lg font-bold text-[#3B2B2A] mb-3">
                  PKR Cash Flow & Transaction Ledger
                </h3>
                <table className="w-full text-left text-xs min-w-[540px]">
                  <thead>
                    <tr className="border-b border-[#3B2B2A]/12 text-[#75605E]">
                      <th className="py-2">Date</th>
                      <th className="py-2">Category</th>
                      <th className="py-2">Description</th>
                      <th className="py-2 text-right">Amount (PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.slice(0, 15).map((tx) => (
                      <tr key={tx.id} className="border-b border-[#3B2B2A]/8">
                        <td className="py-2.5 text-[#75605E]">{formatShortDate(tx.date)}</td>
                        <td className="py-2.5 font-medium text-[#3B2B2A]">{tx.category}</td>
                        <td className="py-2.5 text-[#75605E]">{tx.description}</td>
                        <td
                          className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                            tx.direction === 'inflow' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {tx.direction === 'inflow' ? '+' : '-'}
                          {formatPkr(tx.amountPkr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form
                onSubmit={logExpense}
                className="lg:col-span-4 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3 h-fit"
              >
                <h4 className="font-display text-base font-bold text-[#3B2B2A]">Record Operating Expense</h4>
                <input
                  type="text"
                  required
                  placeholder="Category (e.g. Cloud Kitchen Rent)"
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Description"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Amount in PKR"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#3B2B2A] text-white text-xs font-semibold"
                >
                  Post to Ledger
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 3. HR, PAYROLL & TEAM PERFORMANCE SCORECARDS */}
      {activeTab === 'hr' && data && (
        <div className="space-y-6">
          {/* Payroll Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Monthly Payroll Commitment</p>
              <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
                {formatPkr(data.payrollSummary.totalMonthlyPayrollPkr)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Average Monthly Salary</p>
              <p className="font-mono text-2xl font-bold text-[#8C6BC8] mt-1 tabular-nums">
                {formatPkr(data.payrollSummary.avgMonthlySalaryPkr)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Active Team Headcount</p>
              <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
                {data.employees.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-[#FFF5F9] p-4">
              <p className="text-xs text-[#75605E]">Payroll by Top Dept</p>
              <p className="font-mono text-lg font-bold text-[#E85D88] mt-1 tabular-nums">
                {data.payrollSummary.byDepartment[0]?.department}:{' '}
                {formatPkr(data.payrollSummary.byDepartment[0]?.monthlyPayrollPkr || 0)}
              </p>
            </div>
          </div>

          {/* Department Payroll Allocation */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {data.payrollSummary.byDepartment.map((dept) => (
              <div key={dept.department} className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-3.5 text-xs">
                <p className="font-semibold text-[#3B2B2A]">{dept.department}</p>
                <p className="text-[#75605E] mt-0.5">{dept.headcount} staff</p>
                <p className="font-mono font-bold text-[#E85D88] mt-1 tabular-nums">
                  {formatPkr(dept.monthlyPayrollPkr)}
                </p>
              </div>
            ))}
          </div>

          {/* Employee Scorecards & Payroll Table */}
          <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 overflow-x-auto">
            <h3 className="font-display text-lg font-bold text-[#3B2B2A] mb-3">
              Team Performance Scorecards & Monthly Payroll (PKR)
            </h3>
            <table className="w-full text-left text-xs border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-[#3B2B2A]/12 text-[#75605E]">
                  <th className="py-2.5 pr-3">Rank & Employee</th>
                  <th className="py-2.5 px-2">Role / Dept</th>
                  <th className="py-2.5 px-2">Supervisor</th>
                  <th className="py-2.5 px-2">Attendance</th>
                  <th className="py-2.5 px-2 text-right">Salary (PKR)</th>
                  <th className="py-2.5 px-2 text-right">Taken</th>
                  <th className="py-2.5 px-2 text-right">Done</th>
                  <th className="py-2.5 px-2 text-right">Cancel / Rej</th>
                  <th className="py-2.5 px-2 text-right">Pending</th>
                  <th className="py-2.5 px-2 text-right">Accuracy</th>
                  <th className="py-2.5 px-2 text-right">Handle</th>
                  <th className="py-2.5 pl-2 text-right">Rating</th>
                </tr>
              </thead>
              <tbody>
                {[...data.employees]
                  .sort((a, b) => b.ordersCompleted - a.ordersCompleted)
                  .map((emp, idx) => (
                    <tr key={emp.id} className="border-b border-[#3B2B2A]/8 hover:bg-[#FCF8FA]">
                      <td className="py-3 pr-3">
                        <span className="font-mono font-bold text-[#E85D88] mr-1.5">#{idx + 1}</span>
                        <span className="font-semibold text-[#3B2B2A]">{emp.name}</span>
                      </td>
                      <td className="py-3 px-2 text-[#75605E]">
                        {ROLE_LABELS[emp.role]} · {emp.department}
                      </td>
                      <td className="py-3 px-2 text-[#75605E]">{emp.supervisorName || 'Executive'}</td>
                      <td className="py-3 px-2">
                        {hasManagerAccess ? (
                          <select
                            value={emp.attendanceStatus}
                            onChange={(e) =>
                              updateEmployee(emp.id, e.target.value as EmployeeRecord['attendanceStatus'])
                            }
                            className="rounded-lg border border-[#3B2B2A]/15 bg-white px-2 py-1 text-xs"
                          >
                            <option value="on_shift">On Shift</option>
                            <option value="break">Break</option>
                            <option value="off_duty">Off Duty</option>
                            <option value="absent">Absent</option>
                          </select>
                        ) : (
                          <span className="capitalize font-medium text-[#3B2B2A]">
                            {emp.attendanceStatus.replace(/_/g, ' ')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-medium">
                        {formatPkr(emp.monthlySalaryPkr)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums">{emp.ordersTaken}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {emp.ordersCompleted}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-red-700">
                        {emp.ordersCancelled} / {emp.ordersRejected}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums">{emp.ordersPending}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums">{emp.orderAccuracyPct}%</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums">{emp.avgHandlingMinutes}m</td>
                      <td className="py-3 pl-2 text-right font-mono tabular-nums font-semibold">
                        {emp.customerRating.toFixed(2)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {hasManagerAccess &&
            (userRole === 'owner' || userRole === 'general_manager' || userRole === 'hr_manager') && (
              <form
                onSubmit={addEmployee}
                className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3"
              >
                <h4 className="font-display text-base font-bold text-[#3B2B2A]">Onboard New Team Member</h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    className="rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Staff Email"
                    value={newEmpEmail}
                    onChange={(e) => setNewEmpEmail(e.target.value)}
                    className="rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                  />
                  <select
                    value={newEmpRole}
                    onChange={(e) => setNewEmpRole(e.target.value as UserRole)}
                    className="rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm bg-white"
                  >
                    <option value="employee">Barista / Employee</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="rider">Delivery Rider</option>
                    <option value="operations_manager">Operations Manager</option>
                    <option value="hr_manager">HR Manager</option>
                    <option value="finance_manager">Finance Manager</option>
                    <option value="marketing_manager">Marketing Manager</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Salary PKR"
                      value={newEmpSalary}
                      onChange={(e) => setNewEmpSalary(e.target.value)}
                      className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#3B2B2A] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Add Staff
                    </button>
                  </div>
                </div>
              </form>
            )}
        </div>
      )}

      {/* 4. CONSUMER BEHAVIOUR ANALYSIS & FEEDBACK */}
      {activeTab === 'consumer' && data && (
        <div className="space-y-6">
          {/* Behavior Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Active Customer Base</p>
              <p className="font-mono text-2xl font-bold text-[#3B2B2A] mt-1 tabular-nums">
                {data.consumerBehavior.totalCustomers}
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Repeat Order Rate</p>
              <p className="font-mono text-2xl font-bold text-[#E85D88] mt-1 tabular-nums">
                {data.consumerBehavior.repeatCustomerRatePct}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Avg Cups per Basket</p>
              <p className="font-mono text-2xl font-bold text-[#8C6BC8] mt-1 tabular-nums">
                {data.consumerBehavior.avgCupsPerOrder}
              </p>
            </div>
            <div className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-4">
              <p className="text-xs text-[#75605E]">Top Delivery Neighborhood</p>
              <p className="font-display text-base font-bold text-[#3B2B2A] mt-1 truncate">
                {data.consumerBehavior.topZones[0]?.zone || 'Clifton & DHA'}
              </p>
            </div>
          </div>

          {/* Preferences & Payment Splits */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: 'Milk Base Choices', rows: data.consumerBehavior.milkPreferences },
              { title: 'Sugar Preferences', rows: data.consumerBehavior.sugarPreferences },
              { title: 'Temperature Choices', rows: data.consumerBehavior.temperatureSplit },
            ].map((panel) => (
              <div key={panel.title} className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
                <h4 className="font-display text-sm font-bold text-[#3B2B2A]">{panel.title}</h4>
                <div className="space-y-2 text-xs">
                  {panel.rows.map((r) => (
                    <div key={r.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#3B2B2A]">{r.label}</span>
                        <span className="font-mono text-[#75605E] tabular-nums">{r.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#FAF2F6] overflow-hidden">
                        <div className="h-full rounded-full bg-[#E85D88]" style={{ width: `${r.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
              <h4 className="font-display text-sm font-bold text-[#3B2B2A]">Payment Method Behavior</h4>
              <div className="space-y-2.5 text-xs">
                {data.consumerBehavior.paymentMethodSplit.map((pm) => (
                  <div key={pm.method} className="flex items-center justify-between py-1.5 border-b border-[#3B2B2A]/8 last:border-0">
                    <div>
                      <p className="font-semibold text-[#3B2B2A]">{pm.method}</p>
                      <p className="text-[11px] text-[#75605E]">{pm.count} orders ({pm.pct}%)</p>
                    </div>
                    <span className="font-mono font-semibold text-[#8C6BC8] tabular-nums">
                      {formatPkr(pm.revenuePkr)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-4">
              <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                Most & Least Popular Drinks
              </h3>
              <div className="space-y-2.5">
                {data.productRanking.map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between py-2 border-b border-[#3B2B2A]/8 last:border-0 text-xs"
                  >
                    <span className="font-medium text-[#3B2B2A]">
                      {idx + 1}. {item.name}
                    </span>
                    <span className="font-mono tabular-nums text-[#75605E]">
                      {item.count} cups · {formatPkr(item.revenuePkr)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                Customer Reviews, Complaints & Product Suggestions
              </h3>
              <div className="space-y-3 max-h-[480px] overflow-y-auto">
                {data.reviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl border border-[#3B2B2A]/10 p-4 bg-[#FCF9FC] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#3B2B2A]">
                        {rev.customerName} · {rev.drinkName}
                      </span>
                      <span className="font-mono text-[#E85D88] font-semibold">
                        {rev.type.toUpperCase()} · {rev.rating}/5
                      </span>
                    </div>
                    <p className="text-sm text-[#3B2B2A]">{rev.comment}</p>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-[#75605E]">{formatShortDate(rev.createdAt)}</span>
                      {hasManagerAccess && (
                        <button
                          type="button"
                          onClick={() =>
                            updateReviewStatus(rev.id, rev.status === 'resolved' ? 'open' : 'resolved')
                          }
                          className="px-3 py-1 rounded-lg bg-white border border-[#3B2B2A]/15 text-[#3B2B2A] font-medium flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{rev.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. OPERATIONS & LIVE FLEET */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
                Live Order Processing & Fulfilment
              </h3>
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {staffOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-[#3B2B2A]/10 p-4 bg-[#FCF9FC] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-bold text-[#3B2B2A]">{ord.orderNumber}</span>
                        <span className="text-xs text-[#75605E] ml-2">
                          {ord.customerName} · {ord.delivery.cityZone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {ord.delivery.isDelayed && (
                          <span className="text-xs font-semibold text-amber-700">Delayed</span>
                        )}
                        <span className="font-mono text-sm font-semibold text-[#E85D88] tabular-nums">
                          {formatPkr(ord.totalPkr)}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#75605E]">
                      {ord.items
                        .map((i) => `${i.quantity}x ${i.name} (${i.customization.milk}, ${i.customization.sugarLevel})`)
                        .join(' · ')}
                    </p>

                    {ord.cancellationRequested && ord.status !== 'cancelled' && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                        Customer requested cancellation: {ord.cancellationReason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        value={ord.status}
                        onChange={(e) => updateOrderStatus(ord.id, { status: e.target.value as OrderStatus })}
                        className="rounded-xl border border-[#3B2B2A]/15 bg-white px-2.5 py-1.5 text-xs font-medium"
                      >
                        <option value="placed">Placed</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="brewing">Brewing</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="rejected">Rejected</option>
                      </select>

                      <select
                        value={ord.delivery.riderId || ''}
                        onChange={(e) =>
                          updateOrderStatus(ord.id, {
                            riderId: e.target.value,
                            status:
                              ord.status === 'placed' || ord.status === 'confirmed' || ord.status === 'brewing'
                                ? 'out_for_delivery'
                                : ord.status,
                          })
                        }
                        className="rounded-xl border border-[#3B2B2A]/15 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Assign Delivery Rider...</option>
                        {staffRiders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.status})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, { isDelayed: !ord.delivery.isDelayed })}
                        className="px-2.5 py-1.5 rounded-xl border border-[#3B2B2A]/15 bg-white text-xs text-[#75605E] hover:text-[#3B2B2A]"
                      >
                        {ord.delivery.isDelayed ? 'Clear Delay' : 'Flag Delayed'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              {activeDeliveryOrder && (
                <DeliveryRouteMap
                  delivery={activeDeliveryOrder.delivery}
                  riders={staffRiders}
                  title="Live Cloud Fleet Map"
                  heightClass="h-72"
                />
              )}

              <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-2.5">
                <h4 className="font-display text-base font-bold text-[#3B2B2A]">Rider Performance</h4>
                {staffRiders.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between py-2 border-b border-[#3B2B2A]/8 last:border-0 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#3B2B2A]">{r.name}</p>
                      <p className="text-[#75605E]">
                        {r.vehicle} · {r.locationSharingEnabled ? 'GPS Live' : 'GPS Paused'}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-[#3B2B2A]">{r.deliveriesCompleted} trips</p>
                      <p className="text-[#75605E]">
                        {r.onTimeRatePct}% on-time · {r.avgDeliveryMinutes}m
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. INVENTORY & SUPPLY CHAIN */}
      {activeTab === 'inventory' && data && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 overflow-x-auto">
            <h3 className="font-display text-lg font-bold text-[#3B2B2A] mb-3">
              Ingredient Stock, Expiry & Auto-Reorder Suggestions
            </h3>
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead>
                <tr className="border-b border-[#3B2B2A]/12 text-[#75605E]">
                  <th className="py-2">Ingredient / Packaging</th>
                  <th className="py-2">Supplier</th>
                  <th className="py-2 text-right">Stock</th>
                  <th className="py-2 text-right">Threshold</th>
                  <th className="py-2 text-right">Weekly Burn / Waste</th>
                  <th className="py-2">Expiry</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.inventory.map((item) => {
                  const isLow = item.currentStock <= item.reorderThreshold;
                  return (
                    <tr key={item.id} className="border-b border-[#3B2B2A]/8">
                      <td className="py-3">
                        <p className="font-semibold text-[#3B2B2A]">{item.name}</p>
                        <p className="text-[11px] text-[#75605E]">
                          {item.category} · {formatPkr(item.unitCostPkr)}/{item.unit}
                        </p>
                      </td>
                      <td className="py-3 text-[#75605E]">{item.supplierName}</td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold">
                        <span className={isLow ? 'text-red-700' : 'text-[#3B2B2A]'}>
                          {item.currentStock} {item.unit}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#75605E]">
                        {item.reorderThreshold} {item.unit}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#75605E]">
                        {item.weeklyConsumption} / {item.weeklyWastage} {item.unit}
                      </td>
                      <td className="py-3 text-[#75605E]">{item.expiryDate}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => restockInventory(item.id, item.suggestedReorderQty)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                            isLow
                              ? 'bg-[#E85D88] text-white'
                              : 'bg-[#FAF3F6] text-[#3B2B2A] border border-[#3B2B2A]/12'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3 inline mr-1" />}
                          {hasManagerAccess ? `Reorder +${item.suggestedReorderQty}` : 'Sign In to Reorder'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. MARKETING & CAMPAIGNS */}
      {activeTab === 'marketing' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${hasManagerAccess ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3`}>
            {data.campaigns.map((cmp) => {
              const roi =
                cmp.spendPkr > 0 ? Math.round(((cmp.revenueGeneratedPkr - cmp.spendPkr) / cmp.spendPkr) * 100) : 0;
              return (
                <div
                  key={cmp.id}
                  className="rounded-2xl border border-[#3B2B2A]/10 bg-white p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-display text-base font-bold text-[#3B2B2A]">{cmp.name}</h4>
                      <span className="font-mono text-xs font-semibold text-[#E85D88]">
                        {cmp.promoCode} ({cmp.discountPct}% OFF)
                      </span>
                    </div>
                    <p className="text-xs text-[#75605E] mt-1">
                      {cmp.channel} · {cmp.acquisitions} new customers · {cmp.redemptions} redemptions
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right text-xs font-mono tabular-nums">
                      <p className="font-bold text-[#3B2B2A]">{formatPkr(cmp.revenueGeneratedPkr)}</p>
                      <p className="text-emerald-700">
                        ROI +{roi}% (Spend {formatPkr(cmp.spendPkr)})
                      </p>
                    </div>
                    {hasManagerAccess && (
                      <button
                        type="button"
                        onClick={() => toggleCampaign(cmp)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                          cmp.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {cmp.status === 'active' ? 'Active' : 'Paused'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {hasManagerAccess && (
            <form
              onSubmit={addCampaign}
              className="lg:col-span-4 rounded-3xl border border-[#3B2B2A]/10 bg-white p-5 space-y-3 h-fit"
            >
              <h4 className="font-display text-base font-bold text-[#3B2B2A]">Launch Promo Campaign</h4>
              <input
                type="text"
                required
                placeholder="Campaign Name"
                value={cmpName}
                onChange={(e) => setCmpName(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Promo Code (e.g. PINK25)"
                value={cmpCode}
                onChange={(e) => setCmpCode(e.target.value)}
                className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm uppercase"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={5}
                  max={60}
                  placeholder="Discount %"
                  value={cmpDiscount}
                  onChange={(e) => setCmpDiscount(e.target.value)}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  required
                  placeholder="Budget PKR"
                  value={cmpSpend}
                  onChange={(e) => setCmpSpend(e.target.value)}
                  className="w-full rounded-xl border border-[#3B2B2A]/15 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E85D88] text-white text-xs font-semibold"
              >
                Activate Campaign
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
