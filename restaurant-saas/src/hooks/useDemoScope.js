import { useMemo } from "react";
import { useAuth } from "../contexts/AuthContext";

// Staff scope (CORRECTED 2026-12-03, his order): staff see EVERY order,
// payment proof, waiter call and review for their restaurant, on ANY login
// or browser — "har haal me". A customer orders from their own phone, so
// scoping staff views to one browser hid real orders from the kitchen,
// waiter, admin and cashier. The v4.42 per-browser demo isolation is GONE
// for staff views.
//
// Customer-side privacy is separate and UNCHANGED: a customer still sees
// only their own table's orders (CustomerMenu visibleTableOrders, v4.36).
//
// Returns:
//   undefined — auth is still loading. Callers must NOT subscribe yet.
//   null      — full access (everyone: staff, demo users, super admin).
export function useDemoScope() {
  const { loading } = useAuth();
  return useMemo(() => {
    if (loading) return undefined;
    return null;
  }, [loading]);
}
