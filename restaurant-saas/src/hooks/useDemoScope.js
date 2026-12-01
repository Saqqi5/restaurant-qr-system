import { useMemo } from "react";
import { useAuth } from "../contexts/AuthContext";
import { getCustomerSessionId } from "../utils/session";

// Demo isolation: a demo login (is_demo_user) sees ONLY its own browser's
// orders, payment proofs, waiter calls and reviews — never another
// visitor's data. Two visitors demoing at the same time each see an
// empty kitchen until they place their own order, then only that order.
//
// Returns:
//   undefined — auth is still loading. Callers must NOT subscribe yet:
//     an unfiltered first snapshot would flash other visitors' data.
//   null      — full access (real staff, super admin, platform owner).
//   string    — this browser's session id; pass it as demoSessionId to
//     the db.js subscriptions to scope them to this browser.
export function useDemoScope() {
  const { userProfile, loading } = useAuth();
  return useMemo(() => {
    if (loading) return undefined;
    if (userProfile?.is_demo_user) return getCustomerSessionId();
    return null;
  }, [loading, userProfile]);
}
