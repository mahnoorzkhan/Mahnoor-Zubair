export type UserRole =
  | 'customer'
  | 'owner'
  | 'general_manager'
  | 'hr_manager'
  | 'finance_manager'
  | 'operations_manager'
  | 'marketing_manager'
  | 'supervisor'
  | 'employee'
  | 'rider';

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  owner: 'Owner / Super Admin',
  general_manager: 'General Manager',
  hr_manager: 'HR Manager',
  finance_manager: 'Finance Manager',
  operations_manager: 'Operations Manager',
  marketing_manager: 'Marketing Manager',
  supervisor: 'Supervisor',
  employee: 'Employee / Barista',
  rider: 'Delivery Rider',
};

export interface DietaryProfile {
  age?: number;
  preferences: string[];
  allergies: string[];
  healthNotes?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  address?: string;
  cityZone?: string;
  loyaltyPoints: number;
  dietaryProfile: DietaryProfile;
  passwordHash?: string;
  isDemoAccount?: boolean;
  createdAt: string;
}

export type DrinkCategory =
  | 'Coffee & Espresso'
  | 'Signature Lattes'
  | 'Hot Chocolate'
  | 'Milkshakes'
  | 'Iced Refreshers';

export interface MenuItem {
  id: string;
  name: string;
  subtitle: string;
  category: DrinkCategory;
  description: string;
  basePricePkr: number;
  costPkr: number;
  imageUrl?: string;
  accentColor: string;
  calories: number;
  sugarGrams: number;
  caffeineMg: number;
  proteinGrams: number;
  allergens: string[];
  dietaryTags: string[];
  ingredients: string[];
  available: boolean;
  featured?: boolean;
}

export interface DrinkCustomization {
  size: 'Regular (350ml)' | 'Large (500ml)' | 'Cloud Bottle (750ml)';
  temperature: 'Iced' | 'Hot' | 'Extra Ice' | 'Warm';
  sugarLevel: '0% Unsweetened' | '25% Light' | '50% Half' | '75% Standard' | '100% Sweet';
  milk: 'Whole Dairy' | 'Oat Milk' | 'Almond Milk' | 'Soy Milk' | 'Lactose-Free Milk';
  flavors: string[];
  toppings: string[];
  specialInstructions?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePkr: number;
  costPkr: number;
  customization: DrinkCustomization;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'brewing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export type PaymentMethod = 'online_card' | 'raast_wallet' | 'cash_on_delivery';

export interface RouteCoordinate {
  lat: number;
  lng: number;
  label?: string;
}

export interface DeliveryInfo {
  dispatchHub: RouteCoordinate;
  destination: RouteCoordinate;
  cityZone: string;
  address: string;
  riderId?: string;
  riderName?: string;
  riderLocation?: RouteCoordinate;
  locationSharingEnabled: boolean;
  routeProgress: number; // 0 to 100
  distanceKm: number;
  estimatedMinutes: number;
  actualMinutes?: number;
  isDelayed?: boolean;
  deliveredAt?: string;
  completionNote?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  subtotalPkr: number;
  discountPkr: number;
  deliveryFeePkr: number;
  totalPkr: number;
  totalCostPkr: number;
  promoCode?: string;
  loyaltyPointsUsed: number;
  loyaltyPointsEarned: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pending_cod' | 'refunded';
  status: OrderStatus;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  cancellationRequested?: boolean;
  cancellationReason?: string;
  delivery: DeliveryInfo;
  createdAt: string;
  updatedAt: string;
  isDemoData?: boolean;
}

export interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: 'Executive' | 'Operations' | 'HR' | 'Finance' | 'Marketing' | 'Barista' | 'Delivery';
  supervisorId?: string;
  supervisorName?: string;
  attendanceStatus: 'on_shift' | 'break' | 'off_duty' | 'absent';
  shiftHours: string;
  monthlySalaryPkr: number;
  ordersTaken: number;
  ordersCompleted: number;
  ordersCancelled: number;
  ordersRejected: number;
  ordersPending: number;
  orderAccuracyPct: number;
  avgHandlingMinutes: number;
  customerRating: number;
  isDemoData?: boolean;
}

export interface RiderRecord {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  status: 'available' | 'on_delivery' | 'offline';
  locationSharingEnabled: boolean;
  currentLocation: RouteCoordinate;
  deliveriesCompleted: number;
  onTimeRatePct: number;
  avgDeliveryMinutes: number;
  rating: number;
  activeOrderId?: string;
  isDemoData?: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Milk' | 'Coffee' | 'Chocolate' | 'Syrups & Purees' | 'Toppings' | 'Packaging';
  unit: string;
  currentStock: number;
  reorderThreshold: number;
  suggestedReorderQty: number;
  unitCostPkr: number;
  supplierId: string;
  supplierName: string;
  expiryDate: string;
  weeklyConsumption: number;
  weeklyWastage: number;
  isDemoData?: boolean;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contactPerson: string;
  city: string;
  leadTimeDays: number;
  reliabilityPct: number;
  categories: string[];
}

export interface FinancialTransaction {
  id: string;
  type: 'revenue' | 'cogs' | 'payroll' | 'marketing' | 'logistics' | 'packaging' | 'refund';
  category: string;
  description: string;
  amountPkr: number;
  direction: 'inflow' | 'outflow';
  orderId?: string;
  date: string;
  isDemoData?: boolean;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  promoCode: string;
  discountPct: number;
  minOrderPkr: number;
  channel: 'Instagram & TikTok' | 'Influencer Collab' | 'Loyalty App Push' | 'Referral Program';
  status: 'active' | 'paused' | 'ended';
  spendPkr: number;
  acquisitions: number;
  redemptions: number;
  revenueGeneratedPkr: number;
  isDemoData?: boolean;
}

export interface CustomerReview {
  id: string;
  orderId?: string;
  customerId: string;
  customerName: string;
  drinkName: string;
  rating: number;
  comment: string;
  type: 'review' | 'complaint' | 'suggestion';
  status: 'open' | 'acknowledged' | 'resolved';
  createdAt: string;
  isDemoData?: boolean;
}

export interface DashboardKPIs {
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  delayedOrders: number;
  cancellationRatePct: number;
  totalRevenuePkr: number;
  dailyRevenuePkr: number;
  weeklyRevenuePkr: number;
  monthlyRevenuePkr: number;
  averageOrderValuePkr: number;
  totalCogsPkr: number;
  totalExpensesPkr: number;
  grossProfitPkr: number;
  netProfitPkr: number;
  deliveryCompletionRatePct: number;
  avgDeliveryTimeMinutes: number;
  customerSatisfaction: number;
  inventoryTurnover: number;
  monthlySalesGrowthPct: number;
  teamProductivityScore: number;
  demoRecordCount: number;
  liveRecordCount: number;
}

export interface DemandForecast {
  generatedAt: string;
  projectedWeeklyOrders: number;
  projectedWeeklyRevenuePkr: number;
  forecastTargetRevenuePkr?: number;
  actualRevenueGeneratedPkr?: number;
  forecastReachedPct?: number;
  growthTrendPct: number;
  topPredictedDrinks: Array<{
    name: string;
    predictedOrders: number;
    confidencePct: number;
    reason: string;
  }>;
  ingredientRequirements: Array<{
    ingredient: string;
    requiredQty: string;
    urgency: 'high' | 'medium' | 'low';
  }>;
  staffingRecommendations: Array<{
    shift: string;
    recommendedBaristas: number;
    recommendedRiders: number;
    peakWindow: string;
  }>;
  executiveSummary: string;
}

export interface ProfitAndLossSummary {
  grossRevenuePkr: number;
  discountsAndLoyaltyPkr: number;
  refundsPkr: number;
  netRevenuePkr: number;
  totalCogsPkr: number;
  grossProfitPkr: number;
  grossMarginPct: number;
  payrollExpensePkr: number;
  marketingExpensePkr: number;
  logisticsExpensePkr: number;
  otherOperatingExpensePkr: number;
  totalOperatingExpensesPkr: number;
  netProfitPkr: number;
  netMarginPct: number;
}

export interface DrinkUnitEconomics {
  menuItemId: string;
  name: string;
  category: string;
  sellingPricePkr: number;
  marginalCostPkr: number;
  contributionMarginPkr: number;
  marginPct: number;
  unitsSold: number;
  revenuePkr: number;
  totalCogsPkr: number;
}

export interface MarginalCostAnalysis {
  totalCupsSold: number;
  avgMarginalCostPerCupPkr: number;
  avgMarginalRevenuePerCupPkr: number;
  avgContributionMarginPerCupPkr: number;
  avgMarginalCostPerOrderPkr: number;
  unitEconomics: DrinkUnitEconomics[];
}

export interface ConsumerBehaviorAnalysis {
  totalCustomers: number;
  repeatCustomerRatePct: number;
  avgCupsPerOrder: number;
  milkPreferences: Array<{ label: string; count: number; pct: number }>;
  sugarPreferences: Array<{ label: string; count: number; pct: number }>;
  temperatureSplit: Array<{ label: string; count: number; pct: number }>;
  paymentMethodSplit: Array<{ method: string; count: number; revenuePkr: number; pct: number }>;
  topZones: Array<{ zone: string; orders: number; revenuePkr: number }>;
}

export interface PayrollSummary {
  totalMonthlyPayrollPkr: number;
  avgMonthlySalaryPkr: number;
  payrollToRevenueRatioPct: number;
  byDepartment: Array<{
    department: string;
    headcount: number;
    monthlyPayrollPkr: number;
  }>;
}

export interface BusinessShowcasePayload {
  kpis: DashboardKPIs;
  pnl: ProfitAndLossSummary;
  marginalCost: MarginalCostAnalysis;
  consumerBehavior: ConsumerBehaviorAnalysis;
  payrollSummary: PayrollSummary;
  baselineForecast: DemandForecast;
  productRanking: Array<{ name: string; count: number; revenuePkr: number }>;
  employees: Omit<EmployeeRecord, 'email'>[];
  riders: RiderRecord[];
  inventory: InventoryItem[];
  campaigns: MarketingCampaign[];
  reviews: CustomerReview[];
}

export interface AppDatabase {
  ownerClaimed: boolean;
  users: UserAccount[];
  menu: MenuItem[];
  orders: OrderRecord[];
  employees: EmployeeRecord[];
  riders: RiderRecord[];
  inventory: InventoryItem[];
  suppliers: SupplierRecord[];
  transactions: FinancialTransaction[];
  campaigns: MarketingCampaign[];
  reviews: CustomerReview[];
}
