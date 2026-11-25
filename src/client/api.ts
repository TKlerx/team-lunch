import type {
  Menu,
  MenuItem,
  Poll,
  FoodSelection,
  PersonalMealHistoryByItemId,
  FoodOrder,
  UserPreferences,
  UserMenuDefaultPreference,
  ImportMenuResponse,
  ImportMenuViolation,
  ImportMenuPreviewResponse,
  RemindMissingOrdersResponse,
  MealRecommendationRequest,
  MealRecommendationResponse,
  MealRecommendationExploreResponse,
  MealRecommendationPreVoteRequest,
  MealRecommendationPreVoteResponse,
  MealRecommendationMarkRequest,
  MealRecommendationMarkDeleteResponse,
  MealRecommendationMarkListResponse,
  MealRecommendationMarkResponse,
  MealRecommendationOnboardingCandidatesResponse,
  RecommenderEvaluationRequest,
  RecommenderEvaluationResponse,
  MealAnticipatedLikeSentiment,
  FoodSelectionFallbackCandidate,
  PlaceFallbackOrderRequest,
  PingFallbackCandidateRequest,
  PingFallbackCandidateResponse,
  ShoppingListItem,
  AppVersionResponse,
  RecommenderOfficeExploreRequest,
  RecommenderOfficeExploreResponse,
  RecommenderOfficeModeRequest,
  RecommenderOfficeModeResponse,
  RecommenderStatusResponse,
  RecommenderTrainResponse,
  CreateMenuItemRequest,
  UpdateMenuItemRequest,
  OfficeLocation,
  UpdateOfficeLocationSettingsRequest,
  OrderingPolicyAvailability,
  OrderingPolicyWarningResponse,
  StartPollRequest,
  QuickStartFoodSelectionRequest,
} from '../lib/types.js';
import { withBasePath, withOfficeLocationContext } from './config.js';

type ApiErrorBody = {
  error?: string;
  violations?: ImportMenuViolation[];
  code?: string;
  orderingPolicy?: OrderingPolicyAvailability;
};

type RequestError = Error & {
  status?: number;
  body?: ApiErrorBody;
};

export class OrderingPolicyWarningError extends Error {
  readonly code = 'ORDERING_POLICY_WARNING';
  readonly orderingPolicy: OrderingPolicyAvailability;

  constructor(public body: OrderingPolicyWarningResponse, public status: number) {
    super(body.error);
    this.name = 'OrderingPolicyWarningError';
    this.orderingPolicy = body.orderingPolicy;
  }
}

// ─── Generic helpers ───────────────────────────────────────

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (options?.body) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    headers,
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText })) as ApiErrorBody;
    const err = new Error(body.error ?? res.statusText) as RequestError;
    err.status = res.status;
    err.body = body;
    if (body.code === 'ORDERING_POLICY_WARNING' && body.orderingPolicy && typeof body.error === 'string') {
      throw new OrderingPolicyWarningError(body as OrderingPolicyWarningResponse, res.status);
    }
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function apiPath(path: string): string {
  return withOfficeLocationContext(`/api${path}`);
}

export function normalizePreferenceTerms(terms: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const term of terms) {
    const normalized = term.trim();
    if (!normalized) {
      continue;
    }

    const dedupeKey = normalized.toLocaleLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    result.push(normalized);
  }

  return result;
}

export function updateOfficeLocationSettings(
  officeId: string,
  settings: UpdateOfficeLocationSettingsRequest,
): Promise<{ office: OfficeLocation }> {
  return request(withBasePath(`/api/auth/offices/${encodeURIComponent(officeId)}/settings`), {
    method: 'POST',
    body: JSON.stringify(settings),
  });
}

// ─── Menu API ──────────────────────────────────────────────

export function fetchMenus(): Promise<Menu[]> {
  return request<Menu[]>(apiPath('/menus'));
}

export function fetchAppVersion(): Promise<AppVersionResponse> {
  return request<AppVersionResponse>(withBasePath('/api/version'), {
    cache: 'no-store',
  });
}

export function createMenu(name: string): Promise<Menu> {
  return request<Menu>(apiPath('/menus'), {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export type ImportMenuError = Error & {
  status?: number;
  violations?: ImportMenuViolation[];
};

function wrapImportViolations(err: unknown): never {
  const e = err as RequestError;
  const wrapped = e as ImportMenuError;
  if (e.body?.violations) {
    wrapped.violations = e.body.violations;
  }
  throw wrapped;
}

export async function importMenuJson(payload: unknown): Promise<ImportMenuResponse> {
  try {
    return await request<ImportMenuResponse>(apiPath('/menus/import'), {
      method: 'POST',
      body: JSON.stringify({ payload }),
    });
  } catch (err) {
    wrapImportViolations(err);
  }
}

export async function previewImportMenuJson(payload: unknown): Promise<ImportMenuPreviewResponse> {
  try {
    return await request<ImportMenuPreviewResponse>(apiPath('/menus/import/preview'), {
      method: 'POST',
      body: JSON.stringify({ payload }),
    });
  } catch (err) {
    wrapImportViolations(err);
  }
}

export type UpdateMenuPayload = {
  name: string;
  location?: string | null;
  phone?: string | null;
  url?: string | null;
  orderUrl?: string | null;
};

export function updateMenu(id: string, payload: string | UpdateMenuPayload): Promise<Menu> {
  const bodyPayload = typeof payload === 'string' ? { name: payload } : payload;
  return request<Menu>(apiPath(`/menus/${id}`), {
    method: 'PUT',
    body: JSON.stringify(bodyPayload),
  });
}

export function deleteMenu(id: string): Promise<void> {
  return request<void>(apiPath(`/menus/${id}`), { method: 'DELETE' });
}

export function createMenuItem(menuId: string, payload: CreateMenuItemRequest): Promise<MenuItem> {
  return request<MenuItem>(apiPath(`/menus/${menuId}/items`), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMenuItem(
  menuId: string,
  itemId: string,
  payload: UpdateMenuItemRequest,
): Promise<MenuItem> {
  return request<MenuItem>(apiPath(`/menus/${menuId}/items/${itemId}`), {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteMenuItem(menuId: string, itemId: string): Promise<void> {
  return request<void>(apiPath(`/menus/${menuId}/items/${itemId}`), { method: 'DELETE' });
}

// ─── Poll API ──────────────────────────────────────────────

export function startPoll(
  description: string,
  durationMinutes: number,
  excludedMenuJustifications?: StartPollRequest['excludedMenuJustifications'],
  orderingPolicyJustification?: StartPollRequest['orderingPolicyJustification'],
): Promise<Poll> {
  return request<Poll>(apiPath('/polls'), {
    method: 'POST',
    body: JSON.stringify({ description, durationMinutes, excludedMenuJustifications, orderingPolicyJustification } satisfies StartPollRequest),
  });
}

export function fetchOrderingPolicy(officeLocationId?: string): Promise<OrderingPolicyAvailability> {
  return request<OrderingPolicyAvailability>(
    withOfficeLocationContext('/api/polls/ordering-policy', officeLocationId),
    { cache: 'no-store' },
  );
}

export function fetchPoll(pollId: string, officeLocationId?: string): Promise<Poll> {
  return request<Poll>(withOfficeLocationContext(`/api/polls/${encodeURIComponent(pollId)}`, officeLocationId), { cache: 'no-store' });
}

export function castVote(pollId: string, menuId: string, nickname: string): Promise<Poll> {
  void nickname;
  return request<Poll>(apiPath(`/polls/${pollId}/votes`), {
    method: 'POST',
    body: JSON.stringify({ menuId }),
  });
}

export function withdrawVote(pollId: string, menuId: string, nickname: string): Promise<Poll> {
  void nickname;
  return request<Poll>(apiPath(`/polls/${pollId}/votes`), {
    method: 'DELETE',
    body: JSON.stringify({ menuId }),
  });
}

export function withdrawAllVotes(pollId: string, nickname: string): Promise<Poll> {
  void nickname;
  return request<Poll>(apiPath(`/polls/${pollId}/votes/all`), {
    method: 'DELETE',
    body: JSON.stringify({}),
  });
}

export function extendPoll(pollId: string, extensionMinutes: number): Promise<Poll> {
  return request<Poll>(apiPath(`/polls/${pollId}/extend`), {
    method: 'POST',
    body: JSON.stringify({ extensionMinutes }),
  });
}

export function endPoll(pollId: string): Promise<Poll> {
  return request<Poll>(apiPath(`/polls/${pollId}/end`), { method: 'POST' });
}

export function updatePollTimer(pollId: string, remainingMinutes: number): Promise<Poll> {
  return request<Poll>(apiPath(`/polls/${pollId}/timer`), {
    method: 'POST',
    body: JSON.stringify({ remainingMinutes }),
  });
}

export function randomWinner(pollId: string): Promise<Poll> {
  return request<Poll>(apiPath(`/polls/${pollId}/random-winner`), { method: 'POST' });
}

export function abortPoll(pollId: string): Promise<Poll> {
  return request<Poll>(apiPath(`/polls/${pollId}/abort`), { method: 'POST' });
}

// ─── Food Selection API ────────────────────────────────────

export function startFoodSelection(
  pollId: string,
  durationMinutes: number,
): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath('/food-selections'), {
    method: 'POST',
    body: JSON.stringify({ pollId, durationMinutes }),
  });
}

export function placeOrder(
  selectionId: string,
  nickname: string,
  itemId: string,
  notes?: string,
): Promise<FoodOrder> {
  void nickname;
  return request<FoodOrder>(apiPath(`/food-selections/${selectionId}/orders`), {
    method: 'POST',
    body: JSON.stringify({ itemId, notes }),
  });
}

export function withdrawOrder(selectionId: string, nickname: string, orderId?: string): Promise<void> {
  void nickname;
  return request<void>(apiPath(`/food-selections/${selectionId}/orders`), {
    method: 'DELETE',
    body: JSON.stringify({ orderId }),
  });
}

export function extendFoodSelection(
  selectionId: string,
  extensionMinutes: number,
): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/extend`), {
    method: 'POST',
    body: JSON.stringify({ extensionMinutes }),
  });
}

export function completeFoodSelection(selectionId: string): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/complete`), {
    method: 'POST',
  });
}

export function completeFoodSelectionNow(selectionId: string): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/complete-now`), {
    method: 'POST',
  });
}

export function recommendMeal(selectionId: string, useAi?: boolean): Promise<MealRecommendationResponse> {
  const body: MealRecommendationRequest = { useAi };
  return request<MealRecommendationResponse>(apiPath(`/food-selections/${selectionId}/recommendations`), {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function exploreMeal(selectionId: string): Promise<MealRecommendationExploreResponse> {
  return request<MealRecommendationExploreResponse>(
    apiPath(`/food-selections/${selectionId}/recommendations/explore`),
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export function recommendPreVote(
  pollId?: string,
  limit?: number,
): Promise<MealRecommendationPreVoteResponse> {
  const body: MealRecommendationPreVoteRequest = { pollId, limit };
  return request<MealRecommendationPreVoteResponse>(apiPath('/recommender/pre-vote'), {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function upsertMealRecommendationMark(
  selectionId: string,
  itemId: string,
  sentiment: MealAnticipatedLikeSentiment,
): Promise<MealRecommendationMarkResponse> {
  const body: MealRecommendationMarkRequest = { sentiment };
  return request<MealRecommendationMarkResponse>(apiPath(`/food-selections/${selectionId}/marks/${itemId}`), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function deleteMealRecommendationMark(
  selectionId: string,
  itemId: string,
): Promise<MealRecommendationMarkDeleteResponse> {
  return request<MealRecommendationMarkDeleteResponse>(apiPath(`/food-selections/${selectionId}/marks/${itemId}`), {
    method: 'DELETE',
  });
}

export function fetchMealRecommendationMarks(selectionId: string): Promise<MealRecommendationMarkListResponse> {
  return request<MealRecommendationMarkListResponse>(apiPath(`/food-selections/${selectionId}/marks`));
}

export function fetchMealRecommendationOnboardingCandidates(): Promise<MealRecommendationOnboardingCandidatesResponse> {
  return request<MealRecommendationOnboardingCandidatesResponse>(apiPath('/recommender/onboarding/candidates'));
}

export function fetchRecommenderStatus(): Promise<RecommenderStatusResponse> {
  return request<RecommenderStatusResponse>(apiPath('/admin/recommender/status'));
}

export function trainRecommenderModel(): Promise<RecommenderTrainResponse> {
  return request<RecommenderTrainResponse>(apiPath('/admin/recommender/train'), {
    method: 'POST',
  });
}

export function evaluateRecommenderModel(
  modelVersion?: number,
): Promise<RecommenderEvaluationResponse> {
  const body: RecommenderEvaluationRequest = modelVersion == null ? {} : { modelVersion };
  return request<RecommenderEvaluationResponse>(apiPath('/admin/recommender/evaluate'), {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateRecommenderOfficeMode(
  officeLocationId: string,
  safeMode: RecommenderOfficeModeRequest['safeMode'],
  modelVersion?: number | null,
): Promise<RecommenderOfficeModeResponse> {
  const body: RecommenderOfficeModeRequest =
    modelVersion == null ? { safeMode } : { safeMode, modelVersion };
  return request<RecommenderOfficeModeResponse>(
    apiPath(`/admin/recommender/offices/${officeLocationId}/mode`),
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
}

export function updateRecommenderOfficeExploreEnabled(
  officeLocationId: string,
  enabled: boolean,
): Promise<RecommenderOfficeExploreResponse> {
  const body: RecommenderOfficeExploreRequest = { enabled };
  return request<RecommenderOfficeExploreResponse>(
    apiPath(`/admin/recommender/offices/${officeLocationId}/explore`),
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
}

export function remindMissingOrders(selectionId: string): Promise<RemindMissingOrdersResponse> {
  return request<RemindMissingOrdersResponse>(apiPath(`/food-selections/${selectionId}/remind-missing`), {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchFallbackOrderCandidates(
  selectionId: string,
): Promise<FoodSelectionFallbackCandidate[]> {
  return request<FoodSelectionFallbackCandidate[]>(apiPath(`/food-selections/${selectionId}/fallback-candidates`));
}

export function placeFallbackOrder(
  selectionId: string,
  payload: PlaceFallbackOrderRequest,
): Promise<FoodOrder> {
  return request<FoodOrder>(apiPath(`/food-selections/${selectionId}/fallback-orders`), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function pingFallbackCandidate(
  selectionId: string,
  payload: PingFallbackCandidateRequest,
): Promise<PingFallbackCandidateResponse> {
  return request<PingFallbackCandidateResponse>(apiPath(`/food-selections/${selectionId}/fallback-reminders`), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function rateOrder(
  selectionId: string,
  orderId: string,
  nickname: string,
  rating: number,
  feedbackComment?: string | null,
): Promise<FoodOrder> {
  void nickname;
  return request<FoodOrder>(apiPath(`/food-selections/${selectionId}/orders/${orderId}/rating`), {
    method: 'POST',
    body: JSON.stringify({ rating, feedbackComment }),
  });
}

export function setOrderProcessed(
  selectionId: string,
  orderId: string,
  processed: boolean,
  nickname?: string,
): Promise<FoodOrder> {
  void nickname;
  return request<FoodOrder>(apiPath(`/food-selections/${selectionId}/orders/${orderId}/processed`), {
    method: 'PATCH',
    body: JSON.stringify({ processed }),
  });
}

export function setOrderDelivered(
  selectionId: string,
  orderId: string,
  delivered: boolean,
  nickname?: string,
): Promise<FoodOrder> {
  void nickname;
  return request<FoodOrder>(apiPath(`/food-selections/${selectionId}/orders/${orderId}/delivered`), {
    method: 'PATCH',
    body: JSON.stringify({ delivered }),
  });
}

export async function exportMyOrdersCsv(nickname: string): Promise<Blob> {
  void nickname;
  const url = apiPath('/food-selections/export/mine');
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText })) as ApiErrorBody;
    const err = new Error(body.error ?? res.statusText) as RequestError;
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return res.blob();
}

export function placeDeliveryOrder(
  selectionId: string,
  etaMinutes: number,
  nickname?: string,
): Promise<FoodSelection> {
  void nickname;
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/place-order`), {
    method: 'POST',
    body: JSON.stringify({ etaMinutes }),
  });
}

export function claimOrderingResponsibility(
  selectionId: string,
  nickname?: string,
): Promise<FoodSelection> {
  void nickname;
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/claim-ordering`), {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function updateFoodSelectionTimer(
  selectionId: string,
  remainingMinutes: number,
): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/timer`), {
    method: 'POST',
    body: JSON.stringify({ remainingMinutes }),
  });
}

export function abortFoodSelection(selectionId: string): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/abort`), {
    method: 'POST',
  });
}

export function fetchFoodSelection(selectionId: string, officeLocationId: string): Promise<FoodSelection> {
  return request<FoodSelection>(withOfficeLocationContext(`/api/food-selections/${encodeURIComponent(selectionId)}`, officeLocationId), { cache: 'no-store' });
}

export function fetchPersonalMealHistory(
  selectionId: string,
  officeLocationId: string | null,
  signal: AbortSignal,
): Promise<PersonalMealHistoryByItemId> {
  return request(
    withOfficeLocationContext(`/api/food-selections/${encodeURIComponent(selectionId)}/personal-meal-history`, officeLocationId),
    { cache: 'no-store', signal },
  );
}

export function fetchFoodSelectionsHistory(): Promise<FoodSelection[]> {
  return request<FoodSelection[]>(apiPath('/food-selections/history'));
}

export function updateFoodSelectionEta(
  selectionId: string,
  etaMinutes: number,
): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/eta`), {
    method: 'POST',
    body: JSON.stringify({ etaMinutes }),
  });
}

export function confirmFoodArrival(selectionId: string): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath(`/food-selections/${selectionId}/confirm-arrival`), {
    method: 'POST',
  });
}

export function quickStartFoodSelection(
  durationMinutes: number,
  orderingPolicyJustification?: QuickStartFoodSelectionRequest['orderingPolicyJustification'],
): Promise<FoodSelection> {
  return request<FoodSelection>(apiPath('/food-selections/quick-start'), {
    method: 'POST',
    body: JSON.stringify({ durationMinutes, orderingPolicyJustification } satisfies QuickStartFoodSelectionRequest),
  });
}

export function getUserPreferences(nickname: string): Promise<UserPreferences> {
  void nickname;
  return request<UserPreferences>(apiPath('/user/preferences'));
}

export function updateUserPreferences(
  nickname: string,
  allergies: string[],
  dislikes: string[],
  explorationRate?: number,
  recommendationCount?: number,
): Promise<UserPreferences> {
  void nickname;
  return request<UserPreferences>(apiPath('/user/preferences'), {
    method: 'PUT',
    body: JSON.stringify({ allergies, dislikes, explorationRate, recommendationCount }),
  });
}

export function getUserMenuDefaultPreferences(nickname: string): Promise<UserMenuDefaultPreference[]> {
  void nickname;
  return request<UserMenuDefaultPreference[]>(apiPath('/user/menu-defaults'));
}

export function updateUserMenuDefaultPreference(
  menuId: string,
  nickname: string,
  itemId: string | null,
  defaultComment: string | null,
  allowOrganizerFallback: boolean,
): Promise<UserMenuDefaultPreference> {
  void nickname;
  return request<UserMenuDefaultPreference>(apiPath(`/user/menu-defaults/${menuId}`), {
    method: 'PUT',
    body: JSON.stringify({ itemId, defaultComment, allowOrganizerFallback }),
  });
}

export function fetchShoppingListItems(): Promise<ShoppingListItem[]> {
  return request<ShoppingListItem[]>(apiPath('/shopping-list'));
}

export function createShoppingListItem(name: string, nickname?: string): Promise<ShoppingListItem> {
  void nickname;
  return request<ShoppingListItem>(apiPath('/shopping-list'), {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function markShoppingListItemBought(
  itemId: string,
  nickname?: string,
): Promise<ShoppingListItem> {
  void nickname;
  return request<ShoppingListItem>(apiPath(`/shopping-list/${itemId}/bought`), {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
