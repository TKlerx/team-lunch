// ─── Domain Enums ──────────────────────────────────────────

export type PollStatus = 'active' | 'tied' | 'finished' | 'aborted';

export type FoodSelectionStatus =
  | 'active'
  | 'overtime'
  | 'ordering'
  | 'delivering'
  | 'delivery_due'
  | 'completed'
  | 'aborted';

export type AppPhase =
  | 'NO_MENUS'
  | 'POLL_IDLE'
  | 'POLL_ACTIVE'
  | 'POLL_TIED'
  | 'POLL_FINISHED'
  | 'FOOD_SELECTION_ACTIVE'
  | 'FOOD_SELECTION_OVERTIME'
  | 'FOOD_ORDERING'
  | 'FOOD_DELIVERY_ACTIVE'
  | 'FOOD_DELIVERY_DUE'
  | 'FOOD_SELECTION_COMPLETED';

// ─── Domain models (API response shapes) ───────────────────

export interface Menu {
  id: string;
  name: string;
  location: string | null;
  phone: string | null;
  url: string | null;
  orderUrl: string | null;
  sourceDateCreated: string | null;
  createdAt: string;
  items: MenuItem[];
  itemCount: number;
}

export interface OfficeLocation {
  id: string;
  key: string;
  name: string;
  isActive: boolean;
  autoStartPollEnabled: boolean;
  autoStartPollWeekdays: OfficeWeekday[];
  autoStartPollFinishTime: string | null;
  defaultFoodSelectionDurationMinutes: number;
  orderingIntervalWeeks: OrderingIntervalWeeks;
  timeZone: string;
  orderingAnchorDate: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderingIntervalWeeks = 0 | 1 | 2 | 3 | 4;

export type OrderingPolicyStatus = 'unrestricted' | 'eligible' | 'period_used' | 'not_started';

export interface OrderingPolicyAvailability {
  officeLocationId: string;
  evaluatedAt: string;
  intervalWeeks: OrderingIntervalWeeks;
  timeZone: string;
  anchorDate: string;
  status: OrderingPolicyStatus;
  blockStart: string | null;
  blockEnd: string | null;
  nextEligibleAt: string | null;
}

export interface OrderingPolicyException {
  reason: string;
  actorKey: string;
  actorEmail: string;
  displayNameSnapshot: string;
  decidedAt: string;
  intervalWeeks: Exclude<OrderingIntervalWeeks, 0>;
  timeZone: string;
  anchorDate: string;
  blockStart: string | null;
  blockEnd: string | null;
  nextEligibleAt: string;
  violation: 'period_used' | 'not_started';
  previousCompletedSelectionId: string | null;
  previousCompletedAt: string | null;
}

export type OfficeWeekday =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface MenuItem {
  id: string;
  menuId: string;
  itemNumber?: string | null;
  name: string;
  description: string | null;
  price: number | null;
  tags: string[];
  allergens: string[];
  additives: string[];
  createdAt: string;
}

export interface Poll {
  id: string;
  createdBy?: string | null;
  description: string;
  status: PollStatus;
  startedAt: string;
  endsAt: string;
  endedPrematurely: boolean;
  winnerMenuId: string | null;
  winnerMenuName: string | null;
  winnerSelectedRandomly: boolean;
  createdAt: string;
  // Admin REST only; omitted from non-admin responses and public SSE.
  orderingPolicyException?: OrderingPolicyException | null;
  excludedMenuJustifications: PollExcludedMenuJustification[];
  votes: PollVote[];
  voteCounts: Record<string, number>;
}

export interface PollExcludedMenuJustification {
  menuId: string;
  menuName: string;
  reason: string;
}

export interface PollVote {
  id: string;
  pollId: string;
  menuId: string;
  menuName: string;
  nickname: string;
  actorKey?: string | null;
  actorEmail?: string | null;
  displayNameSnapshot?: string | null;
  castAt: string;
}

export interface LunchPhaseAction {
  kind: 'closed' | 'reopened' | 'claimed' | 'placed';
  displayName: string;
  at: string;
}

export interface PersonalMealHistory {
  orderCount: number;
  ratings: number[];
}

export type PersonalMealHistoryByItemId = Record<string, PersonalMealHistory>;

export interface FoodSelection {
  id: string;
  createdBy?: string | null;
  pollId: string;
  menuId: string | null;
  menuName: string;
  status: FoodSelectionStatus;
  startedAt: string;
  endsAt: string;
  orderPlacedAt: string | null;
  orderPlacedBy: string | null;
  phaseActions?: LunchPhaseAction[];
  completedAt: string | null;
  etaMinutes: number | null;
  etaSetAt: string | null;
  deliveryDueAt: string | null;
  createdAt: string;
  // Admin REST only; projected from the originating poll.
  orderingPolicyException?: OrderingPolicyException | null;
  orders: FoodOrder[];
}

export interface FoodOrder {
  id: string;
  selectionId: string;
  nickname: string;
  actorKey?: string | null;
  actorEmail?: string | null;
  displayNameSnapshot?: string | null;
  itemId: string | null;
  itemName: string;
  notes: string | null;
  feedbackComment?: string | null;
  processed?: boolean;
  processedAt?: string | null;
  delivered?: boolean;
  deliveredAt?: string | null;
  orderedAt: string;
  rating?: number | null;
  ratedAt?: string | null;
}

export interface FoodSelectionFallbackCandidate {
  nickname: string;
  actorKey?: string;
  itemId: string;
  itemName: string;
  itemNumber?: string | null;
  defaultComment?: string | null;
}

export interface UserPreferences {
  userKey: string;
  allergies: string[];
  dislikes: string[];
  explorationRate: number;
  recommendationCount: number;
  updatedAt: string;
}

export interface UserMenuDefaultPreference {
  userKey: string;
  menuId: string;
  itemId: string | null;
  defaultComment: string | null;
  allowOrganizerFallback: boolean;
  updatedAt: string;
}

// ─── Meal recommendations ──────────────────────────────────

export type MealRecommendationSource =
  | 'deterministic'
  | 'ai_assisted'
  | 'deterministic_fallback'
  | 'safe_learned'
  | 'explore'
  | 'pre_vote';

export type RecommenderSafeMode = 'baseline' | 'learned';
export type RecommenderModelStatus = 'trained' | 'active' | 'retired';
export type MealAnticipatedLikeSentiment = 'like' | 'dislike';

export type MealRecommendationSignal =
  | 'personal_rating'
  | 'taste_match'
  | 'default_meal'
  | 'office_popularity'
  | 'preference_match'
  | 'preference_warning'
  | 'recency';

export interface MealRecommendationRequest {
  useAi?: boolean;
}

export type MealRecommendationExploreRequest = Record<string, never>;

export interface MealRecommendationItem {
  itemId: string | null;
  itemName: string;
  rank: number;
  score: number;
  reason: string;
  sourceSignals: MealRecommendationSignal[];
  aiAssisted: boolean;
}

export interface MealRecommendationResponse {
  impressionId: string;
  foodSelectionId: string;
  source: MealRecommendationSource;
  generatedAt: string;
  items: MealRecommendationItem[];
  warnings: string[];
}

export type MealRecommendationExploreResponse = MealRecommendationResponse;

export interface MealRecommendationPreVoteRequest {
  pollId?: string;
  limit?: number;
}

export interface MealRecommendationPreVoteItem {
  menuId: string;
  menuName: string;
  itemId: string;
  itemName: string;
  rank: number;
  score: number;
  reason: string;
  sourceSignals: MealRecommendationSignal[];
  aiAssisted: boolean;
}

export interface MealRecommendationPreVoteResponse {
  source: 'pre_vote';
  pollId?: string;
  items: MealRecommendationPreVoteItem[];
  warnings: string[];
}

export interface MealRecommendationMark {
  itemId: string;
  itemIdentityKey: string;
  sentiment: MealAnticipatedLikeSentiment;
}

export interface MealRecommendationMarkResponse {
  itemIdentityKey: string;
  sentiment: MealAnticipatedLikeSentiment;
}

export interface MealRecommendationMarkRequest {
  sentiment: MealAnticipatedLikeSentiment;
}

export interface MealRecommendationMarkListResponse {
  marks: MealRecommendationMark[];
}

export interface MealRecommendationMarkDeleteResponse {
  removed: true;
}

export interface MealRecommendationOnboardingCandidate {
  itemId: string;
  itemName: string;
  itemIdentityKey: string;
  tags: string[];
}

export interface MealRecommendationOnboardingCandidatesResponse {
  candidates: MealRecommendationOnboardingCandidate[];
}

export interface RecommenderTrainResponse {
  modelVersion: number;
  trainingSampleCount: number;
}

export interface RecommenderEvaluationRequest {
  modelVersion?: number;
}

export interface RecommenderEvaluationOfficeResult {
  officeLocationId: string;
  baselineTop3HitRate: number;
  modelTop3HitRate: number;
  marginPoints: number;
  sampleCount: number;
}

export interface RecommenderEvaluationResponse {
  results: RecommenderEvaluationOfficeResult[];
}

export interface RecommenderStatusOffice {
  officeLocationId: string;
  safeMode: RecommenderSafeMode;
  exploreEnabled: boolean;
  latestMargin: number | null;
}

export interface RecommenderStatusResponse {
  activeModelVersion: number | null;
  offices: RecommenderStatusOffice[];
}

export interface RecommenderOfficeModeRequest {
  safeMode: RecommenderSafeMode;
  modelVersion?: number;
}

export interface RecommenderOfficeModeResponse {
  officeLocationId: string;
  safeMode: RecommenderSafeMode;
  activeModelVersion: number | null;
}

export interface RecommenderOfficeExploreRequest {
  enabled: boolean;
}

export interface RecommenderOfficeExploreResponse {
  officeLocationId: string;
  exploreEnabled: boolean;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  requestedBy: string;
  bought: boolean;
  boughtBy: string | null;
  boughtAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppVersionResponse {
  version: string;
  gitSha: string | null;
  gitBranch: string | null;
  buildTime: string | null;
  dirty: boolean | null;
  nodeVersion: string;
  environment: string;
}

// ─── Auth config ────────────────────────────────────────────

export type AuthMethod = 'entra' | 'local';
export type DisplayNameSource = 'local' | 'entra';

export const LOCAL_PASSWORD_MIN_LENGTH = 8;
export const LOCAL_PASSWORD_MAX_LENGTH = 200;

export type AuthConfigResponse = {
  auth: {
    entraEnabled: boolean;
    localEnabled: boolean;
    authenticated: boolean;
    databaseUnavailable?: boolean;
    warning?: string;
    user: {
      username: string;
      actorKey?: string;
      method: AuthMethod;
      displayName: string | null;
      displayNameSource: DisplayNameSource | null;
    } | null;
    officeLocation: { id: string; key: string; name: string } | null;
    officeLocations: OfficeLocation[];
    accessibleOfficeLocations: Array<{ id: string; key: string; name: string; isActive: boolean }>;
    approvalRequired: boolean;
    approved: boolean;
    blocked: boolean;
    isAdmin: boolean;
    role: 'admin' | 'user' | null;
    pendingApprovals: Array<{ email: string; requestedAt: string }>;
    users: Array<{
      email: string;
      displayName: string | null;
      displayNameSource: DisplayNameSource | null;
      localAccount: boolean;
      protectedBootstrapAdmin: boolean;
      approved: boolean;
      blocked: boolean;
      isAdmin: boolean;
      officeLocationId: string | null;
      officeLocationKey: string | null;
      officeLocationName: string | null;
      assignedOfficeLocationIds: string[];
      assignedOfficeLocations: Array<{ id: string; key: string; name: string; isActive: boolean }>;
      requestedAt: string;
      approvedAt: string | null;
      blockedAt: string | null;
      updatedAt: string;
    }>;
  };
};

// ─── API Request shapes ────────────────────────────────────

export interface CreateMenuRequest {
  name: string;
}

export interface UpdateMenuRequest {
  name: string;
  location?: string | null;
  phone?: string | null;
  url?: string | null;
  orderUrl?: string | null;
}

export interface CreateMenuItemRequest {
  name: string;
  description?: string;
  itemNumber?: string | null;
  price?: number | null;
  tags?: string[];
  allergens?: string[];
  additives?: string[];
}

export interface UpdateMenuItemRequest {
  name: string;
  description?: string;
  itemNumber?: string | null;
  price?: number | null;
  tags?: string[];
  allergens?: string[];
  additives?: string[];
}

export interface ImportMenuViolation {
  path: string;
  message: string;
}

export interface ImportMenuRequest {
  payload: unknown;
}

export interface ImportMenuResponse {
  menu: Menu;
  created: boolean;
}

export interface ImportMenuItemSummary {
  created: number;
  updated: number;
  deleted: number;
}

export interface ImportMenuPreviewResponse {
  menuName: string;
  menuExists: boolean;
  itemSummary: ImportMenuItemSummary;
}

export interface StartPollRequest {
  orderingPolicyJustification?: string;
  description: string;
  durationMinutes: number;
  excludedMenuJustifications?: Array<{
    menuId: string;
    reason: string;
  }>;
}

export interface CastVoteRequest {
  menuId: string;
  nickname?: string;
}

export interface WithdrawVoteRequest {
  menuId: string;
  nickname?: string;
}

export interface ExtendPollRequest {
  extensionMinutes: number;
}

export type RandomWinnerRequest = Record<string, never>;

export interface StartFoodSelectionRequest {
  pollId: string;
  durationMinutes: number;
}

export interface PlaceOrderRequest {
  nickname?: string;
  itemId: string;
  notes?: string;
}

export interface WithdrawOrderRequest {
  nickname?: string;
  orderId?: string;
}

export interface RateFoodOrderRequest {
  nickname?: string;
  rating: number;
  feedbackComment?: string | null;
}

export interface UpdateFoodOrderProcessedRequest {
  processed: boolean;
  nickname?: string;
}

export interface UpdateFoodOrderDeliveredRequest {
  delivered: boolean;
  nickname?: string;
}

export interface AbortFoodSelectionRequest {
  reason?: string;
}

export interface ExtendFoodSelectionRequest {
  extensionMinutes: number;
}

export interface UpdateRemainingTimerRequest {
  remainingMinutes: number;
}

export interface QuickStartFoodSelectionRequest {
  orderingPolicyJustification?: string;
  durationMinutes: number;
}

export interface UpdateFoodSelectionEtaRequest {
  etaMinutes: number;
}

export interface PlaceDeliveryOrderRequest {
  etaMinutes: number;
  nickname?: string;
}

export interface ClaimOrderingResponsibilityRequest {
  nickname?: string;
}

export type RemindMissingOrdersRequest = Record<string, never>;

export interface RemindMissingOrdersResponse {
  remindedCount: number;
}

export interface PlaceFallbackOrderRequest {
  nickname: string;
  actingNickname?: string;
}

export interface PingFallbackCandidateRequest {
  nickname: string;
  actingNickname?: string;
}

export interface PingFallbackCandidateResponse {
  targetNickname: string;
}

export interface UpdateUserPreferencesRequest {
  nickname?: string;
  allergies: string[];
  dislikes: string[];
  explorationRate?: number;
  recommendationCount?: number;
}

export interface UpdateUserMenuDefaultPreferenceRequest {
  nickname?: string;
  itemId: string | null;
  defaultComment?: string | null;
  allowOrganizerFallback: boolean;
}

export interface CreateShoppingListItemRequest {
  name: string;
  nickname?: string;
}

export interface MarkShoppingListItemBoughtRequest {
  nickname?: string;
}

export interface LocalLoginRequest {
  username: string;
  password: string;
}

export interface LocalLoginResponse {
  username: string;
  method: AuthMethod;
  displayName: string | null;
  displayNameSource: DisplayNameSource | null;
}

export interface UpdateOfficeLocationSettingsRequest {
  // Omitted fields preserve stored values for older clients.
  orderingIntervalWeeks?: OrderingIntervalWeeks;
  timeZone?: string;
  orderingAnchorDate?: string;
  autoStartPollEnabled: boolean;
  autoStartPollWeekdays: OfficeWeekday[];
  autoStartPollFinishTime: string | null;
  defaultFoodSelectionDurationMinutes: number;
}

// ─── API Response shapes ───────────────────────────────────

export interface ErrorResponse {
  error: string;
}

export interface OrderingPolicyWarningResponse extends ErrorResponse {
  code: 'ORDERING_POLICY_WARNING';
  orderingPolicy: OrderingPolicyAvailability;
}

// ─── SSE Event Types ───────────────────────────────────────

export interface InitialStatePayload {
  // Absent on legacy hydration; null means policy evaluation is unavailable.
  orderingPolicy?: OrderingPolicyAvailability | null;
  activePoll: Poll | null;
  activeFoodSelection: FoodSelection | null;
  latestCompletedPoll: Poll | null;
  latestCompletedFoodSelection: FoodSelection | null;
  completedFoodSelectionsHistory: FoodSelection[];
  defaultFoodSelectionDurationMinutes: number;
}

export type SSEEvent =
  | { type: 'initial_state'; payload: InitialStatePayload }
  | { type: 'ordering_policy_changed'; payload: { officeLocationId: string } }
  | { type: 'menu_created'; payload: { menu: Menu } }
  | { type: 'menu_updated'; payload: { menu: Menu } }
  | { type: 'menu_deleted'; payload: { menuId: string } }
  | { type: 'item_created'; payload: { item: MenuItem } }
  | { type: 'item_updated'; payload: { item: MenuItem } }
  | { type: 'item_deleted'; payload: { itemId: string; menuId: string } }
  | { type: 'shopping_list_item_added'; payload: { item: ShoppingListItem } }
  | { type: 'shopping_list_item_updated'; payload: { item: ShoppingListItem } }
  | { type: 'poll_started'; payload: { poll: Poll } }
  | { type: 'vote_cast'; payload: { poll: Poll } }
  | { type: 'vote_withdrawn'; payload: { poll: Poll } }
  | { type: 'poll_ended'; payload: { pollId: string; status: 'finished' | 'tied' | 'aborted'; endedPrematurely?: boolean; winner?: { menuId: string; menuName: string; selectedRandomly: boolean } } }
  | { type: 'poll_extended'; payload: { pollId: string; newEndsAt: string } }
  | { type: 'food_selection_started'; payload: { foodSelection: FoodSelection } }
  | { type: 'order_placed'; payload: { order: FoodOrder } }
  | { type: 'order_updated'; payload: { order: FoodOrder } }
  | { type: 'order_withdrawn'; payload: { nickname: string; actorKey?: string | null; selectionId: string; orderId?: string } }
  | { type: 'food_selection_overtime'; payload: { foodSelectionId: string } }
  | { type: 'food_selection_extended'; payload: { foodSelectionId: string; newEndsAt: string; phaseActions?: LunchPhaseAction[] } }
  | { type: 'food_selection_ordering_started'; payload: { foodSelection: FoodSelection } }
  | { type: 'food_selection_ordering_claimed'; payload: { foodSelection: FoodSelection } }
  | {
      type: 'food_selection_fallback_pinged';
      payload: {
        foodSelectionId: string;
        menuName: string;
        targetNickname: string;
        targetActorKey?: string;
        actorNickname: string;
        itemName: string;
        itemNumber?: string | null;
      };
    }
  | { type: 'food_selection_delivery_started'; payload: { foodSelection: FoodSelection } }
  | { type: 'food_selection_delivery_due'; payload: { foodSelectionId: string } }
  | { type: 'food_selection_completed'; payload: { foodSelection: FoodSelection } }
  | { type: 'food_selection_aborted'; payload: { foodSelectionId: string } }
  | { type: 'auth_session_revoked'; payload: { actorKey: string; reason: 'account_updated' | 'account_deleted' } }
  | {
      type: 'food_selection_eta_updated';
      payload: { foodSelectionId: string; etaMinutes: number; etaSetAt: string; deliveryDueAt: string };
    };
