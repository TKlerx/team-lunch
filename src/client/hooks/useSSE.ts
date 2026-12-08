import { useEffect, useRef } from 'react';
import { useAppDispatch, useOrderingPolicyRefreshHandler, unavailableOrderingPolicy } from '../context/AppContext.js';
import { createOrderingPolicyConnection } from './useOrderingPolicy.js';
import { getAuthenticatedActorKey, getAuthenticatedAuthMethod } from '../auth.js';
import { sendBrowserNotification } from './usePhaseNotifications.js';
import type {
  InitialStatePayload,
  Menu,
  MenuItem,
  Poll,
  FoodSelection,
  FoodOrder,
  ShoppingListItem,
  SSEEvent,
} from '../../lib/types.js';
import { withBasePath, withOfficeLocationContext } from '../config.js';

interface HealthResponse {
  status: 'ok' | 'degraded';
  db: {
    connected: boolean;
    attemptCount: number;
  };
}

function notificationsEnabledInStorage(): boolean {
  try {
    const stored = localStorage.getItem('team_lunch_phase_notifications_enabled');
    return stored === null || stored === 'true';
  } catch {
    return true;
  }
}

function currentNicknameFromStorage(): string | null {
  try {
    const value =
      localStorage.getItem('team_lunch_actor_key')?.trim() ??
      '';
    return value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.status !== 'ok' && candidate.status !== 'degraded') return false;
  if (!candidate.db || typeof candidate.db !== 'object') return false;
  const db = candidate.db as Record<string, unknown>;
  return typeof db.connected === 'boolean' && typeof db.attemptCount === 'number';
}

async function fetchJsonArray<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  if (response.ok === false) {
    throw new Error(`Request failed: ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error('Expected array response');
  }

  return payload as T[];
}

/**
 * Connects to the SSE endpoint and dispatches state updates.
 * Also fetches the initial menus list via REST.
 * Must be called inside an AppProvider.
 */
export function useSSE(selectedOfficeLocationId?: string | null): void {
  const dispatch = useAppDispatch();
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const policyRefreshHandler = useOrderingPolicyRefreshHandler();
  const officeLocationId = selectedOfficeLocationId?.trim() || null;
  const actorKey = getAuthenticatedActorKey();
  const authMethod = getAuthenticatedAuthMethod();
  const currentScope = useRef({ officeLocationId, actorKey, authMethod });
  currentScope.current = { officeLocationId, actorKey, authMethod };

  useEffect(() => {
    let isMounted = true;
    const isCurrent = () => isMounted && currentScope.current.officeLocationId === officeLocationId &&
      currentScope.current.actorKey === actorKey && currentScope.current.authMethod === authMethod &&
      getAuthenticatedActorKey() === actorKey && getAuthenticatedAuthMethod() === authMethod;
    const policy = createOrderingPolicyConnection(actorKey && authMethod ? officeLocationId : null, dispatch, isCurrent);
    policyRefreshHandler.current = policy.refresh;
    dispatchRef.current({ type: 'RESET_TO_INITIAL_STATE' });
    void policy.reconnect();

    const fetchHealthStatus = async () => {
      try {
        const response = await fetch(withBasePath('/api/health'), { cache: 'no-store' });
        const payload = (await response.json()) as unknown;

        if (!isMounted) {
          return;
        }

        if (!isHealthResponse(payload)) {
          policy.cancel();
          dispatchRef.current({ type: 'RESET_TO_INITIAL_STATE' });
          return;
        }

        dispatchRef.current({
          type: 'SET_DB_CONNECTIVITY',
          payload: {
            connected: payload.db.connected,
            attemptCount: payload.db.attemptCount,
          },
        });
      } catch {
        if (!isMounted) {
          return;
        }

        dispatchRef.current({
          type: 'SET_DB_CONNECTIVITY',
          payload: {
            connected: false,
            attemptCount: 0,
          },
        });
      }
    };

    void fetchHealthStatus();
    const healthInterval = window.setInterval(() => {
      void fetchHealthStatus();
    }, 2000);

    // Fetch menus list (not included in SSE initial_state)
    fetchJsonArray<Menu>(withOfficeLocationContext('/api/menus', officeLocationId))
      .then((menus) => dispatchRef.current({ type: 'SET_MENUS', payload: menus }))
      .catch(() => {
        /* menu fetch failure is non-fatal — SSE events will provide updates */
      });

    fetchJsonArray<FoodSelection>(
      withOfficeLocationContext('/api/food-selections/history', officeLocationId),
    )
      .then((history) => dispatchRef.current({ type: 'SET_COMPLETED_HISTORY', payload: history }))
      .catch(() => {
        /* history fetch failure is non-fatal — initial_state or later events will sync */
      });

    fetchJsonArray<ShoppingListItem>(withOfficeLocationContext('/api/shopping-list', officeLocationId))
      .then((items) => dispatchRef.current({ type: 'SET_SHOPPING_LIST', payload: items }))
      .catch(() => {
        /* shopping-list fetch failure is non-fatal — later SSE events will sync */
      });

    // Connect to SSE endpoint
    const es = new EventSource(withOfficeLocationContext('/api/events', officeLocationId));

    es.addEventListener('ordering_policy_changed', (e: MessageEvent) => {
      if (!isCurrent()) return;
      try {
        const payload = JSON.parse(e.data) as { officeLocationId?: string };
        if (payload?.officeLocationId === officeLocationId) void policy.refresh();
      } catch {
        // Malformed invalidation cannot establish availability or select an office.
      }
    });

    es.addEventListener('initial_state', (e: MessageEvent) => {
      if (!isCurrent()) return;
      try {
        const payload = JSON.parse(e.data) as InitialStatePayload;
        dispatchRef.current({ type: 'INITIAL_STATE', payload });
        policy.hydrate(payload.orderingPolicy);
      } catch {
        policy.cancel();
        dispatchRef.current({ type: 'RESET_TO_INITIAL_STATE' });
      }
    });

    // ── Menu events ────────────────────────────────────
    es.addEventListener('menu_created', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { menu: Menu };
      dispatchRef.current({ type: 'MENU_CREATED', payload });
    });

    es.addEventListener('menu_updated', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { menu: Menu };
      dispatchRef.current({ type: 'MENU_UPDATED', payload });
    });

    es.addEventListener('menu_deleted', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { menuId: string };
      dispatchRef.current({ type: 'MENU_DELETED', payload });
    });

    es.addEventListener('item_created', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { item: MenuItem };
      dispatchRef.current({ type: 'ITEM_CREATED', payload });
    });

    es.addEventListener('item_updated', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { item: MenuItem };
      dispatchRef.current({ type: 'ITEM_UPDATED', payload });
    });

    es.addEventListener('item_deleted', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { itemId: string; menuId: string };
      dispatchRef.current({ type: 'ITEM_DELETED', payload });
    });

    es.addEventListener('shopping_list_item_added', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { item: ShoppingListItem };
      dispatchRef.current({ type: 'SHOPPING_LIST_ITEM_ADDED', payload });
    });

    es.addEventListener('shopping_list_item_updated', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { item: ShoppingListItem };
      dispatchRef.current({ type: 'SHOPPING_LIST_ITEM_UPDATED', payload });
    });

    // ── Poll events ────────────────────────────────────
    es.addEventListener('poll_started', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { poll: Poll };
      dispatchRef.current({ type: 'POLL_STARTED', payload });
    });

    es.addEventListener('vote_cast', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { poll: Poll };
      dispatchRef.current({ type: 'VOTE_CAST', payload });
    });

    es.addEventListener('vote_withdrawn', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { poll: Poll };
      dispatchRef.current({ type: 'VOTE_WITHDRAWN', payload });
    });

    es.addEventListener('poll_ended', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as {
        pollId: string;
        status: 'finished' | 'tied' | 'aborted';
        endedPrematurely?: boolean;
        winner?: { menuId: string; menuName: string; selectedRandomly: boolean };
      };
      dispatchRef.current({ type: 'POLL_ENDED', payload });
    });

    es.addEventListener('poll_extended', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { pollId: string; newEndsAt: string };
      dispatchRef.current({ type: 'POLL_EXTENDED', payload });
    });

    // ── Food selection events ──────────────────────────
    es.addEventListener('food_selection_started', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelection: FoodSelection };
      dispatchRef.current({ type: 'FOOD_SELECTION_STARTED', payload });
    });

    es.addEventListener('order_placed', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { order: FoodOrder };
      dispatchRef.current({ type: 'ORDER_PLACED', payload });
    });

    es.addEventListener('order_updated', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { order: FoodOrder };
      dispatchRef.current({ type: 'ORDER_UPDATED', payload });
    });

    es.addEventListener('order_withdrawn', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as {
        nickname: string;
        actorKey?: string | null;
        selectionId: string;
        orderId?: string;
      };
      dispatchRef.current({ type: 'ORDER_WITHDRAWN', payload });
    });

    es.addEventListener('food_selection_overtime', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelectionId: string };
      dispatchRef.current({ type: 'FOOD_SELECTION_OVERTIME', payload });
    });

    es.addEventListener('food_selection_extended', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as Extract<SSEEvent, { type: 'food_selection_extended' }>['payload'];
      dispatchRef.current({ type: 'FOOD_SELECTION_EXTENDED', payload });
    });

    es.addEventListener('food_selection_ordering_started', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelection: FoodSelection };
      dispatchRef.current({ type: 'FOOD_SELECTION_ORDERING_STARTED', payload });
    });

    es.addEventListener('food_selection_ordering_claimed', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelection: FoodSelection };
      dispatchRef.current({ type: 'FOOD_SELECTION_ORDERING_CLAIMED', payload });
    });

    es.addEventListener('food_selection_fallback_pinged', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as {
        foodSelectionId: string;
        menuName: string;
        targetNickname: string;
        targetActorKey?: string;
        actorNickname: string;
        itemName: string;
        itemNumber?: string | null;
      };

      const currentNickname = currentNicknameFromStorage();
      if (!notificationsEnabledInStorage() || !currentNickname) {
        return;
      }
      if (currentNickname.trim().toLowerCase() !== (payload.targetActorKey ?? payload.targetNickname).trim().toLowerCase()) {
        return;
      }

      const defaultMealLabel = payload.itemNumber
        ? `${payload.itemNumber} ${payload.itemName}`
        : payload.itemName;
      void sendBrowserNotification(
        'Team Lunch is waiting for your order',
        `${payload.actorNickname} is waiting for your ${payload.menuName} choice. ` +
          `Your saved default meal is ${defaultMealLabel}.`,
      );
    });

    es.addEventListener('food_selection_delivery_started', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelection: FoodSelection };
      dispatchRef.current({ type: 'FOOD_SELECTION_DELIVERY_STARTED', payload });
    });

    es.addEventListener('food_selection_delivery_due', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelectionId: string };
      dispatchRef.current({ type: 'FOOD_SELECTION_DELIVERY_DUE', payload });
    });

    es.addEventListener('food_selection_completed', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelection: FoodSelection };
      dispatchRef.current({ type: 'FOOD_SELECTION_COMPLETED', payload });
    });

    es.addEventListener('food_selection_aborted', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as { foodSelectionId: string };
      dispatchRef.current({ type: 'FOOD_SELECTION_ABORTED', payload });
    });

    es.addEventListener('food_selection_eta_updated', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as {
        foodSelectionId: string;
        etaMinutes: number;
        etaSetAt: string;
        deliveryDueAt: string;
      };
      dispatchRef.current({ type: 'FOOD_SELECTION_ETA_UPDATED', payload });
    });

    es.addEventListener('auth_session_revoked', (e: MessageEvent) => {
      const payload = JSON.parse(e.data) as {
        actorKey: string;
        reason: 'account_updated' | 'account_deleted';
      };
      const currentActorKey = currentNicknameFromStorage();
      if (!currentActorKey || currentActorKey.trim().toLowerCase() !== payload.actorKey.trim().toLowerCase()) {
        return;
      }
      if (!isCurrent()) return;
      policy.cancel();
      dispatchRef.current({ type: 'RESET_TO_INITIAL_STATE' });
      localStorage.removeItem('team_lunch_auth_method');
      localStorage.removeItem('team_lunch_auth_role');
      localStorage.removeItem('team_lunch_actor_key');
      localStorage.removeItem('team_lunch_display_name');
      window.location.reload();
    });

    // ── Connection status ──────────────────────────────
    let refreshOnOpen = false;
    es.onopen = () => {
      if (!isCurrent()) return;
      dispatchRef.current({ type: 'SET_CONNECTED', payload: true });
      if (refreshOnOpen) void policy.reconnect();
      refreshOnOpen = true;
    };

    es.onerror = () => {
      if (!isCurrent()) return;
      refreshOnOpen = true;
      dispatchRef.current({ type: 'SET_CONNECTED', payload: false });
    };

    return () => {
      isMounted = false;
      policy.cancel();
      if (policyRefreshHandler.current === policy.refresh) {
        policyRefreshHandler.current = null;
        dispatchRef.current({ type: 'SET_ORDERING_POLICY', payload: unavailableOrderingPolicy });
      }
      window.clearInterval(healthInterval);
      es.close();
    };
  }, [officeLocationId, actorKey, authMethod, dispatch, policyRefreshHandler]);
}
