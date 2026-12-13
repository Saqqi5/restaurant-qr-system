import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTenant } from "../contexts/TenantContext";
import { useAuth } from "../contexts/AuthContext";
import {
  subscribeToMenu, createOrder, subscribeToTableOrders, subscribeToSessionOrders,
  createPayment, subscribeToPayment, calculateBill, isExpiredDemoItem, sortCategories,
  ensureCustomerAuth,
  getOrderPayable, getEffectiveDiscount, getItemPrice, getItemOriginalPrice, callWaiter, submitReview
} from "../config/db";
import { canUseDelivery } from "../config/plans";
import { formatPrice } from "../utils/currency";
import { downscaleImage } from "../utils/image";
import { getCustomerSessionId, getDemoHiddenDishes } from "../utils/session";
import CartDrawer from "../components/customer/CartDrawer";
import MenuGrid from "../components/customer/MenuGrid";
import OrderTracker from "../components/customer/OrderTracker";
import RestaurantHeader from "../components/customer/RestaurantHeader";
import RestaurantLogo from "../components/customer/RestaurantLogo";
import ReceiptModal from "../components/ReceiptModal";
import SplitText from "../components/react-bits/SplitText/SplitText";
import FadeContent from "../components/react-bits/FadeContent/FadeContent";
import QrCode from "../components/QrCode";

export default function CustomerMenu() {
  const { restaurant, tableNumber, restaurantId, loading } = useTenant();
  const { userProfile, loading: authLoading, canAccessRestaurant } = useAuth();
  const navigate = useNavigate();
  const currency = restaurant?.currency || "$";
  // Active promo (if any) replaces the regular discount rate — the
  // cart preview, the FAB total and the placed order all use it.
  const effDiscount = getEffectiveDiscount(restaurant);
  // Payment accounts come from the restaurant's own settings (editable in
  // Settings > Payment Methods). Only methods the restaurant actually
  // configured are offered — no demo fallback, so money never looks like
  // it goes to "Saqlyn Payments" for a real restaurant.
  const PAYMENT_DETAILS = {
    easypaisa: restaurant?.payment_easypaisa_number ? {
      icon: "📱",
      name: "EasyPaisa",
      detail: "Send to account:",
      number: restaurant.payment_easypaisa_number,
      accountName: restaurant.payment_easypaisa_name || restaurant?.name || "",
    } : null,
    jazzcash: restaurant?.payment_jazzcash_number ? {
      icon: "💜",
      name: "JazzCash",
      detail: "Send to mobile account:",
      number: restaurant.payment_jazzcash_number,
      accountName: restaurant.payment_jazzcash_name || restaurant?.name || "",
    } : null,
    bank: restaurant?.payment_bank_iban ? {
      icon: "🏦",
      name: "Bank Transfer",
      detail: "IBAN:",
      number: restaurant.payment_bank_iban,
      accountName: restaurant.payment_bank_name || restaurant?.name || "",
    } : null,
  };
  const configuredMethods = Object.keys(PAYMENT_DETAILS).filter((k) => PAYMENT_DETAILS[k]);
  const [menuItems, setMenuItems] = useState([]);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  // Tip + bill split (Pay Bill sheet): the tip the customer adds, and the
  // number of people splitting the bill equally. The payment amount is the
  // customer's share (bill + tip) / people; the cashier verifies each
  // share and the order becomes paid once all shares are in.
  const [tipAmount, setTipAmount] = useState(0);
  const [splitCount, setSplitCount] = useState(1);
  // Star rating after payment (1–5 stars + an optional note). Submitted
  // once per visit; the restaurant's review link (Google Business,
  // Facebook page or any other — Settings → review_url) is offered after.
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSent, setRatingSent] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);

  async function handleSubmitRating() {
    if (!rating || ratingBusy || ratingSent) return;
    setRatingBusy(true);
    try {
      await submitReview(restaurantId, {
        orderId: activeOrders[0]?.id || null,
        tableNumber: isDeliveryMode ? 0 : effectiveTable,
        rating,
        comment: ratingComment,
        sessionId: mySessionId,
      });
      setRatingSent(true);
    } catch (e) {
      // A failed rating is silent — the customer can tap again.
    }
    setRatingBusy(false);
  }
  // Call Waiter — one tap summons staff to this table; the button shows
  // "Waiter is on the way" until staff acknowledge it.
  const [waiterCalled, setWaiterCalled] = useState(false);
  const [waiterCallError, setWaiterCallError] = useState(false);
  // Token system (v4.49): this browser's anonymous UID, resolved on mount.
  // Order reads are locked to it in firestore.rules — without it the
  // table subscription below is denied and ordering is blocked.
  const [customerUid, setCustomerUid] = useState(null);
  // Ordering failure message (e.g. Anonymous sign-in not enabled yet) —
  // shown as a banner above the menu; the menu itself still loads.
  const [orderError, setOrderError] = useState("");
  const [callingWaiter, setCallingWaiter] = useState(false);

  async function handleCallWaiter() {
    if (!effectiveTable || callingWaiter || waiterCalled) return;
    setCallingWaiter(true);
    setWaiterCallError(false);
    try {
      await callWaiter(restaurantId, effectiveTable, mySessionId);
      setWaiterCalled(true);
    } catch (e) {
      // A failed call must SHOW — silently swallowing it left the customer
      // thinking staff were coming while nobody was notified (2026-12-03).
      setWaiterCallError(true);
    }
    setCallingWaiter(false);
  }
  // True while an order is being sent — the Place Order button is disabled
  // in that window, so a double tap can never book the order twice.
  const [placingOrder, setPlacingOrder] = useState(false);
  const [tableOrders, setTableOrders] = useState([]);
  // This browser's customer identity (localStorage). Every phone is its
  // own space: a customer sees only their own orders (visibleTableOrders
  // below) — never another customer's bill. There is NO table lock: anyone
  // at the table can order from their own phone, and staff see every
  // order for the table (his 2026-12-03 order — separate space, not a lock).
  const [mySessionId] = useState(() => getCustomerSessionId());
  // Another customer's orders at this table are NEVER shown here: a new
  // customer sitting down later the same day must not see the previous
  // customer's order, bill or slip — their "My Orders" list and receipt
  // come only from their own session. Staff orders (created_by is a staff
  // uid / "server", not a cust_ session) belong to the table, so they stay
  // visible — the server takes the order, the customer at the table pays it.
  const visibleTableOrders = tableOrders.filter(
    (o) => !(typeof o.created_by === "string" && o.created_by.startsWith("cust_") && o.created_by !== mySessionId)
  );
  // Unpaid ones only — used for the bill total, the badge and Pay Bill.
  // Cancelled orders drop out at once (they are never served or paid).
  const activeOrders = visibleTableOrders.filter((o) => o.payment_status === "unpaid" && o.status !== "cancelled");

  const [view, setView] = useState("menu");
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Home ordering (no table in the link): the customer picks Dine-in
  // (types their table number) or Home Delivery (name/phone/address).
  // Deep link from the public "Order Online" directory: ?mode=delivery
  // skips the dine-in/delivery chooser and goes straight to delivery
  // (address form, then menu). The chooser is still shown for plain
  // /r/{id} links.
  const [orderMode, setOrderMode] = useState(() => (
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mode") === "delivery"
      ? "delivery" : null
  )); // null | "dine_in" | "delivery"
  const [typedTable, setTypedTable] = useState("");
  const [tableConfirmed, setTableConfirmed] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState({ name: "", phone: "", address: "" });
  const [deliveryStarted, setDeliveryStarted] = useState(false);
  const [deliveryError, setDeliveryError] = useState("");
  const effectiveTable = tableNumber || (orderMode === "dine_in" && tableConfirmed && typedTable ? parseInt(typedTable, 10) : null);
  const isDeliveryMode = tableNumber == null && orderMode === "delivery" && deliveryStarted;
  // Home Delivery is a Premium feature: the plan must allow it AND the
  // owner must have switched it on in Settings.
  const deliveryOffered = canUseDelivery(restaurant?.plan, restaurant);
  const deliveryFee = Number(restaurant?.delivery_fee) || 0;
  const freeDeliveryAbove = Number(restaurant?.free_delivery_above) || 0;

  // Payment flow state
  const [paymentStage, setPaymentStage] = useState(null); // null | "bill" | "pay" | "cod" | "uploading" | "waiting" | "verified"
  const [paymentId, setPaymentId] = useState(null);
  // The orders this payment covered (saved at submit time — after
  // verification activeOrders is empty, so the IDs are remembered here
  // for the receipt download).
  const [paidOrderIds, setPaidOrderIds] = useState([]);
  const [showReceipt, setShowReceipt] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [selectedMethod, setSelectedMethod] = useState("easypaisa");
  const fileInputRef = useRef(null);

  // If the saved selection is not configured (e.g. EasyPaisa removed),
  // fall back to the first configured method instead of crashing.
  const activeMethodKey = configuredMethods.includes(selectedMethod)
    ? selectedMethod
    : configuredMethods[0];
  const activeMethod = activeMethodKey ? PAYMENT_DETAILS[activeMethodKey] : null;

  // The slip for this payment: the orders it covered, combined into one
  // bill (a table can have a main order + add-on orders). Read from the
  // live tableOrders so the paid status / method is current.
  const receiptOrders = visibleTableOrders.filter((o) => paidOrderIds.includes(o.id));
  const receiptOrder = receiptOrders.length === 0 ? null : receiptOrders.length === 1 ? receiptOrders[0] : {
    ...receiptOrders[0],
    items: receiptOrders.flatMap((o) => o.items || []),
    subtotal: receiptOrders.reduce((s, o) => s + (o.subtotal ?? (o.items || []).reduce((a, i) => a + i.price * i.quantity, 0)), 0),
    total: receiptOrders.reduce((s, o) => s + (Number(o.total) || 0), 0),
    discount_amount: receiptOrders.reduce((s, o) => s + (Number(o.discount_amount) || 0), 0),
    tax_amount: receiptOrders.reduce((s, o) => s + (Number(o.tax_amount) || 0), 0),
    tip_amount: receiptOrders.reduce((s, o) => s + (Number(o.tip_amount) || 0), 0),
    amount_paid: receiptOrders.reduce((s, o) => s + (Number(o.amount_paid) || 0), 0),
    manual_discount_amount: receiptOrders.reduce((s, o) => s + (Number(o.manual_discount_amount) || 0), 0),
    payment_status: "paid",
    payment_method: receiptOrders[0]?.payment_method || "",
  };

  useEffect(() => {
    if (!restaurantId) return;
    // Hidden (soft-deleted) dishes never reach the customer menu. On a demo
    // restaurant, dishes hidden in THIS browser (localStorage, 24h) are
    // hidden here too — another browser still sees them.
    const isDemo = restaurant?.is_demo === true;
    const unsub = subscribeToMenu(restaurantId, (items) => setMenuItems(items.filter((i) => !i.deleted && !(isDemo && getDemoHiddenDishes(restaurantId).has(i.id)) && !(isDemo && isExpiredDemoItem(restaurantId, i)))));
    return unsub;
  }, [restaurantId, restaurant?.is_demo]);

  // Resolve the anonymous customer identity once, on mount. Staff testing
  // the menu keep their own UID (they are already signed in).
  useEffect(() => {
    let live = true;
    ensureCustomerAuth()
      .then((uid) => { if (live) setCustomerUid(uid); })
      .catch((e) => {
        if (!live) return;
        setOrderError(e?.code === "auth/operation-not-allowed"
          ? "Ordering is being set up — please order at the counter for now."
          : "Could not start your session — please try again or order at the counter.");
      });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!restaurantId) return;
    let unsub;
    // Token system: the subscription waits for the anonymous UID and is
    // scoped to it server-side — without the UID the query is denied by
    // the locked rules, so an unresolved identity shows no orders.
    if (!customerUid) { setTableOrders([]); return; }
    if (isDeliveryMode) {
      // No table: this browser's own delivery orders, by session id.
      unsub = subscribeToSessionOrders(restaurantId, customerUid, mySessionId, (orders) => {
        setTableOrders(orders);
      });
    } else if (effectiveTable) {
      unsub = subscribeToTableOrders(restaurantId, effectiveTable, customerUid, (orders) => {
        setTableOrders(orders);
      });
    } else {
      setTableOrders([]);
    }
    return () => unsub?.();
  }, [restaurantId, effectiveTable, isDeliveryMode, mySessionId, customerUid]);

  // Subscribe to payment when waiting for verification
  useEffect(() => {
    if (!paymentId || paymentStage !== "waiting") return;
    const unsub = subscribeToPayment(paymentId, (payment) => {
      if (payment?.status === "verified") {
        setPaymentStage("verified");
      }
    });
    return unsub;
  }, [paymentId, paymentStage]);

  function addToCart(item, size) {
    // A size option (Half/Full, Small/Large) is its own cart line — the
    // same dish in two sizes never merges. The price is locked at add time.
    // Called with a cart item (from the drawer) the line is found by _key.
    const sizeLabel = size?.label || item.size_label || "";
    const key = item._key || (sizeLabel ? `${item.id}__${sizeLabel}` : item.id);
    setCart((prev) => {
      const existing = prev.find((c) => (c._key || c.id) === key);
      if (existing) {
        return prev.map((c) => (c._key || c.id) === key ? { ...c, quantity: c.quantity + 1 } : c);
      }
      // The dish is charged at its promo price while the offer runs (a
      // size price wins over the promo) — the original price rides along
      // so the bill and slip can show it struck through.
      const price = size ? Number(size.price) : (item._key ? item.price : getItemPrice(item));
      return [...prev, { ...item, _key: key, size_label: sizeLabel, quantity: 1, notes: item.notes || "", price, original_price: size ? Number(size.price) : (item._key ? (item.original_price || item.price) : (getItemOriginalPrice(item) || 0)) }];
    });
  }

  function removeFromCart(itemId) {
    setCart((prev) => {
      const existing = prev.find((c) => (c._key || c.id) === itemId);
      if (existing?.quantity > 1) {
        return prev.map((c) => (c._key || c.id) === itemId ? { ...c, quantity: c.quantity - 1 } : c);
      }
      return prev.filter((c) => (c._key || c.id) !== itemId);
    });
  }

  function updateNotes(itemId, notes) {
    setCart((prev) => prev.map((c) => (c._key || c.id) === itemId ? { ...c, notes } : c));
  }

  async function placeOrder() {
    if (!cart.length) return;
    // Double-tap guard: a second tap while the first order is still being
    // sent is ignored, so the order can never be booked twice.
    if (placingOrder) return;
    // Token system: make sure the anonymous identity exists before the
    // order is written — the locked rules reject an order with no owner.
    setOrderError("");
    let uid = customerUid;
    if (!uid) {
      try {
        uid = await ensureCustomerAuth();
        setCustomerUid(uid);
      } catch (e) {
        setOrderError(e?.code === "auth/operation-not-allowed"
          ? "Ordering is being set up — please order at the counter for now."
          : "Could not start your session — please try again or order at the counter.");
        return;
      }
    }
    // Delivery: name/phone/address are required; the fee is flat (free
    // above the restaurant's threshold) and added after tax.
    let deliveryFeeForOrder = 0;
    if (isDeliveryMode) {
      if (!deliveryInfo.name.trim() || !deliveryInfo.phone.trim() || !deliveryInfo.address.trim()) {
        setDeliveryError("Please fill in your name, phone number and delivery address.");
        return;
      }
      const cartBill = calculateBill(cart, Number(restaurant?.tax_rate) || 0, effDiscount.rate, effDiscount.amount);
      deliveryFeeForOrder = (freeDeliveryAbove > 0 && cartBill.total >= freeDeliveryAbove) ? 0 : deliveryFee;
    } else {
      if (!effectiveTable) return;
    }
    setPlacingOrder(true);
    try {
      const created = await createOrder(restaurantId, {
        table_number: isDeliveryMode ? 0 : effectiveTable,
        items: cart.map(i => ({
          item_id: i.id,
          name: i.name,
          price: i.price,
          // The struck-through original price when the dish was on a
          // promo offer — the slip shows it next to the charged price.
          original_price: i.original_price || 0,
          quantity: i.quantity,
          notes: i.notes,
          prep_time_minutes: i.prep_time_minutes,
          // Kitchen station + dish detail ride along so the kitchen can
          // group by station and show the size / spice on the ticket.
          station: i.station || i.category || "Kitchen",
          category: i.category || "",
          spice_level: i.spice_level || "",
          size_label: i.size_label || "",
        })),
        created_by: mySessionId,
        // Demo note: on a demo restaurant stamp this browser's session
        // (metadata only — staff see every order since v4.47).
        demo_session: restaurant?.is_demo ? mySessionId : undefined,
        // Add-on: this table already has an active order, so the kitchen
        // serves this one on priority. (Delivery orders are never add-ons.)
        is_addon: !isDeliveryMode && activeOrders.length > 0,
        ...(isDeliveryMode ? {
          order_type: "delivery",
          customer_name: deliveryInfo.name.trim(),
          customer_phone: deliveryInfo.phone.trim(),
          delivery_address: deliveryInfo.address.trim(),
          delivery_fee: deliveryFeeForOrder,
        } : {}),
      });
      // The cart clears the moment the order is confirmed — the selected
      // items are gone at once, so there is nothing left to re-place.
      setCart([]);
      setCartOpen(false);
      setPlacedOrder(created);
      setOrderPlaced(true);
      setView("orders");
      setTimeout(() => setOrderPlaced(false), 4000);
    } catch (e) {
      // Ordering failed (e.g. rules not published yet, or the session was
      // lost) — say so plainly instead of failing silently.
      setOrderError(e?.message || "Could not place the order — please try again or order at the counter.");
    } finally {
      setPlacingOrder(false);
    }
  }

  function handleProofFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setPaymentError("File is too large. Please use an image under 5MB.");
      return;
    }
    setPaymentError("");
    setProofFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setProofPreview(ev.target.result);
    reader.readAsDataURL(file);
  }

  async function handleSubmitPayment() {
    setPaymentError("");
    // Token system: the payment record is stamped with the anonymous UID
    // and the locked rules reject it without one.
    if (!customerUid) {
      try {
        setCustomerUid(await ensureCustomerAuth());
      } catch (e) {
        setPaymentError(e?.code === "auth/operation-not-allowed"
          ? "Ordering is being set up — please pay at the counter for now."
          : "Could not start your session — please try again or pay at the counter.");
        return;
      }
    }
    if (!proofFile) {
      setPaymentError("Please upload your payment screenshot to proceed.");
      return;
    }
    setUploading(true);
    try {
      // Calculate total from all active orders (after any per-order
      // manual discount — the customer pays the payable, not the bill),
      // minus what is already paid, plus the tip they added. With a
      // split, this payment is one person's share (bill + tip) / people.
      const alreadyPaid = activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0);
      const billTotal = activeOrders.reduce((s, o) => s + getOrderPayable(o).payable, 0);
      const remaining = Math.max(0, billTotal - alreadyPaid);
      const total = Number(((remaining + tipAmount) / splitCount).toFixed(2));
      const tipForThisPayment = Number((tipAmount / splitCount).toFixed(2));
      const allItems = activeOrders.flatMap(o => o.items || []);

      // Compress the screenshot to a data URL stored in the payment record.
      // No Firebase Storage needed (Storage requires the paid Blaze plan).
      const screenshotUrl = await downscaleImage(proofFile, 800, 0.72);
      if (screenshotUrl.length > 700000) {
        setPaymentError("Screenshot is too large. Please use a smaller image.");
        setUploading(false);
        return;
      }

      // Create payment record in Firestore (delivery payments carry
      // tableNumber 0 — the cash counter shows them as 🛵 Delivery).
      const payment = await createPayment({
        restaurantId,
        tableNumber: isDeliveryMode ? 0 : effectiveTable,
        orderType: isDeliveryMode ? "delivery" : "dine_in",
        orderId: activeOrders[0]?.id || null,
        method: activeMethodKey,
        orderIds: activeOrders.map((o) => o.id),
        amount: total,
        tip_amount: tipForThisPayment,
        items: allItems,
        screenshotUrl,
        // Demo note: on a demo restaurant stamp this browser's session
        // (metadata only — the demo cashier sees every proof since v4.47).
        demo_session: restaurant?.is_demo ? mySessionId : undefined,
      });

      setPaymentId(payment.id);
      setPaidOrderIds(activeOrders.map((o) => o.id));
      setPaymentStage("waiting");
    } catch (err) {
      console.error("Payment submission failed:", err);
      setPaymentError("Failed to submit payment. Please try again.");
    }
    setUploading(false);
  }

  function closePayment() {
    setPaymentStage(null);
    setPaymentId(null);
    setPaidOrderIds([]);
    setShowReceipt(false);
    setProofFile(null);
    setProofPreview(null);
    setPaymentError("");
    setSelectedMethod("easypaisa");
  }

  // Categories in display order: the restaurant's own order from Settings
  // (menu_category_order) first, then the standard Starters-first order.
  // The menu opens at the top — the first category — so a customer sees
  // the whole menu by scrolling, never by tapping every tab.
  const categories = sortCategories([...new Set(menuItems.map((i) => i.category))], restaurant);
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const orderTotal = activeOrders.reduce((s, o) => s + getOrderPayable(o).payable, 0);
  const allOrderItems = activeOrders.flatMap(o => o.items || []);
  // Bill breakdown for the payment sheet (orders store these since the
  // tax/discount billing update; fall back gracefully for older orders).
  const billSubtotal = activeOrders.reduce((s, o) => s + (o.subtotal ?? o.total ?? 0), 0);
  const billDiscount = activeOrders.reduce((s, o) => s + (o.discount_amount || 0), 0);
  const billTax = activeOrders.reduce((s, o) => s + (o.tax_amount || 0), 0);
  const billDeliveryFee = activeOrders.reduce((s, o) => s + (o.delivery_fee || 0), 0);
  const billManualDiscount = activeOrders.reduce((s, o) => s + getOrderPayable(o).discount, 0);
  // Fee for the CURRENT cart (delivery only): flat, free above the threshold.
  const cartBill = calculateBill(cart, Number(restaurant?.tax_rate) || 0, effDiscount.rate, effDiscount.amount);
  const cartDeliveryFee = isDeliveryMode
    ? ((freeDeliveryAbove > 0 && cartBill.total >= freeDeliveryAbove) ? 0 : deliveryFee)
    : 0;

  // The restaurant's own brand colours theme the whole customer page:
  // primary colours the header, the brighter accent colours the buttons,
  // prices and active states. Falls back to SAQLYN green.
  const themePrimary = restaurant?.theme?.primary || "#20C997";
  const themeAccent = restaurant?.theme?.accent || "#17A884";
  const themeVars = {
    "--color-primary": themeAccent,
    "--color-primary-dark": themePrimary,
    "--color-green": themePrimary,
  };

  if (loading || authLoading) return <CustomerSkeleton />;

  if (!restaurant) {
    return (
      <div className="error-state">
        <div className="error-icon">🍽️</div>
        <h2>Restaurant not found</h2>
        <p>Please scan the correct QR code or ask your server for help.</p>
      </div>
    );
  }

  // Frozen by the super admin: the whole restaurant stops publicly — no
  // menu, no ordering — until it is unfrozen. The super admin can still
  // preview the menu.
  if (restaurant?.is_frozen === true && userProfile?.role !== "super_admin") {
    return (
      <div className="error-state">
        <div className="error-icon">🧊</div>
        <h2>This restaurant is currently unavailable</h2>
        <p>Ordering is paused for this restaurant. Please contact the restaurant for more information.</p>
      </div>
    );
  }

  // Staff of one restaurant must never see another restaurant's menu or
  // its table orders. The customer menu is public for real customers
  // (anonymous), but a signed-in staff member belongs to exactly one
  // restaurant — opening any other restaurant's menu is blocked here.
  // A multi-branch owner (restaurant_ids) may open any of their branches.
  // The super admin (no restaurant of their own) is exempt.
  const STAFF_DASHBOARD = {
    general_admin: "/admin/restaurant",
    kitchen: "/admin/kitchen",
    cash_counter: "/admin/cash",
    server: "/admin/server",
  };
  if (
    userProfile &&
    userProfile.role !== "super_admin" &&
    userProfile.restaurant_id &&
    !canAccessRestaurant(restaurantId)
  ) {
    return (
      <div className="error-state">
        <div className="error-icon">⛔</div>
        <h2>This menu belongs to another restaurant</h2>
        <p>You are signed in as staff of another restaurant. Please use your own restaurant&apos;s QR code or dashboard.</p>
        <button
          className="btn-primary"
          onClick={() => navigate(STAFF_DASHBOARD[userProfile.role] || "/login")}
        >
          Go to my dashboard
        </button>
      </div>
    );
  }

  if (!tableNumber) {
    // No table in the link: home-ordering entry. Dine-in customers type
    // their table number; delivery customers leave their details first.
    // Restaurants without Home Delivery keep the old "scan your table"
    // message exactly as before.
    if (!deliveryOffered) {
      return (
        <div className="customer-app" style={themeVars}>
          <RestaurantHeader restaurant={restaurant} hideIndicator />
          <div className="error-state">
            <div className="error-icon">🪑</div>
            <h2>No table assigned</h2>
            <p>Please scan the QR code on your table to start ordering.</p>
          </div>
        </div>
      );
    }
    if (orderMode === null) {
      return (
        <div className="customer-app" style={themeVars}>
          <RestaurantHeader restaurant={restaurant} hideIndicator />
          <FadeContent blur duration={0.8} once>
          <div className="error-state">
            <div className="error-icon">🍽️</div>
            <SplitText tag="h2" text={`Welcome to ${restaurant?.name || ""}`} delay={40} duration={0.9} splitType="words" textAlign="center" />
            <p>How would you like to order?</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", maxWidth: 320, marginTop: 8 }}>
            <button className="btn-primary" onClick={() => setOrderMode("dine_in")}>
              🍽️ Dine-in at the restaurant
            </button>
            <button className="btn-primary" onClick={() => setOrderMode("delivery")}>
              🛵 Home Delivery{deliveryFee > 0 ? ` — ${formatPrice(deliveryFee, currency)} fee` : " — Free delivery"}
            </button>
          </div>
          {restaurant?.delivery_areas && (
            <p style={{ fontSize: 13, color: "var(--color-muted)" }}>Delivers to: {restaurant.delivery_areas}</p>
          )}
          </div>
          </FadeContent>
        </div>
      );
    }
    if (orderMode === "dine_in" && !tableConfirmed) {
      return (
        <div className="customer-app" style={themeVars}>
          <RestaurantHeader restaurant={restaurant} hideIndicator />
          <div className="error-state">
          <div className="error-icon">🪑</div>
          <h2>Your table number</h2>
          <p>Enter the number on your table to start ordering.</p>
          <div style={{ display: "flex", gap: 8, width: "100%", maxWidth: 340 }}>
            <input
              type="number" min="1" max={restaurant?.table_count || 50}
              value={typedTable}
              onChange={(e) => setTypedTable(e.target.value)}
              placeholder="e.g. 5"
              style={{ flex: 1, padding: "12px 14px", borderRadius: 10, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "inherit", fontSize: 16, minWidth: 0 }}
            />
            <button
              className="btn-primary"
              disabled={!typedTable || Number(typedTable) < 1 || Number(typedTable) > (restaurant?.table_count || 50)}
              onClick={() => setTableConfirmed(true)}
            >
              Start ordering →
            </button>
          </div>
          <button className="btn-secondary" style={{ marginTop: 12 }} onClick={() => { setOrderMode(null); setTypedTable(""); }}>
            ← Back
          </button>
          </div>
        </div>
      );
    }
    if (orderMode === "delivery" && !deliveryStarted) {
      return (
        <div className="customer-app" style={themeVars}>
          <RestaurantHeader restaurant={restaurant} modeLabel="Home Delivery" />
          <FadeContent blur duration={0.8} once>
          <div className="error-state">
          <div className="error-icon">🛵</div>
          <h2>Home Delivery</h2>
          <p>Your details — the rider needs these to reach you.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: 340, textAlign: "left" }}>
            <input
              value={deliveryInfo.name}
              onChange={(e) => setDeliveryInfo({ ...deliveryInfo, name: e.target.value })}
              placeholder="Your name"
              style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "inherit", fontSize: 15 }}
            />
            <input
              value={deliveryInfo.phone}
              onChange={(e) => setDeliveryInfo({ ...deliveryInfo, phone: e.target.value })}
              placeholder="Phone number (e.g. 0300-1234567)"
              inputMode="tel"
              style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "inherit", fontSize: 15 }}
            />
            <textarea
              value={deliveryInfo.address}
              onChange={(e) => setDeliveryInfo({ ...deliveryInfo, address: e.target.value })}
              placeholder="Full delivery address"
              rows={3}
              style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "inherit", fontSize: 15, resize: "vertical" }}
            />
            {deliveryError && <div className="error-banner">{deliveryError}</div>}
            <button
              className="btn-primary"
              onClick={() => {
                if (!deliveryInfo.name.trim() || !deliveryInfo.phone.trim() || !deliveryInfo.address.trim()) {
                  setDeliveryError("Please fill in your name, phone number and delivery address.");
                  return;
                }
                setDeliveryError("");
                setDeliveryStarted(true);
              }}
            >
              See menu →
            </button>
            <button className="btn-secondary" onClick={() => setOrderMode(null)}>
              ← Back
            </button>
          </div>
          <p style={{ fontSize: 13, color: "var(--color-muted)" }}>
            Delivery fee {deliveryFee > 0 ? formatPrice(deliveryFee, currency) : "Free"}
            {freeDeliveryAbove > 0 ? ` · Free above ${formatPrice(freeDeliveryAbove, currency)}` : ""}
            {restaurant?.delivery_areas ? ` · Delivers to: ${restaurant.delivery_areas}` : ""}
          </p>
          </div>
          </FadeContent>
        </div>
      );
    }
    // Dine-in with a confirmed table, or delivery with details saved:
    // fall through to the menu below.
  }

  return (
    <div className="customer-app" style={themeVars}>
      <RestaurantHeader restaurant={restaurant} tableNumber={effectiveTable} modeLabel={isDeliveryMode ? "Home Delivery" : undefined} />

      <nav className="customer-nav">
        <button
          className={`nav-tab ${view === "menu" ? "active" : ""}`}
          onClick={() => setView("menu")}
        >
          Menu
        </button>
        <button
          className={`nav-tab ${view === "orders" ? "active" : ""}`}
          onClick={() => setView("orders")}
        >
          My Orders
          {activeOrders.length > 0 && (
            <span className="badge">{activeOrders.length}</span>
          )}
        </button>
      </nav>

      {orderPlaced && (
        <div className="order-success-banner">
          ✅ Order {placedOrder ? `#${placedOrder.order_number ?? placedOrder.id?.slice(-6).toUpperCase()} ` : ""}placed! {isDeliveryMode ? "Your food is being prepared — the rider will bring it to your door." : "Kitchen is preparing your food."}
        </div>
      )}

      {orderError && (
        <div style={{ margin: "12px 16px 0", padding: "12px 14px", borderRadius: 12, background: "#FDECEA", color: "#9B1C1C", fontSize: 14, fontWeight: 600 }}>
          {orderError}
        </div>
      )}

      {view === "menu" && (
        <>
          <div className="menu-search-row">
            <input
              type="search"
              className="menu-search-input"
              placeholder="🔍 Search dishes…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <MenuGrid
            items={searchTerm.trim()
              ? menuItems.filter((i) => i.name.toLowerCase().includes(searchTerm.trim().toLowerCase()))
              : menuItems}
            searchActive={!!searchTerm.trim()}
            categories={categories}
            cart={cart}
            onAdd={addToCart}
            onRemove={removeFromCart}
            currency={currency}
          />
        </>
      )}

      {view === "orders" && (
        <>
          <OrderTracker orders={visibleTableOrders} currency={currency} restaurantId={restaurantId} sessionId={mySessionId} restaurant={restaurant} />
          <div className="order-more-section">
            <button className="btn-order-more" onClick={() => setView("menu")}>
              ➕ Order more items
            </button>
          </div>
          {activeOrders.length > 0 && (
            <div className="pay-now-section">
              <button
                className="btn-pay-now"
                onClick={() => setPaymentStage("bill")}
              >
                💳 Pay Bill — {formatPrice(orderTotal, currency)}
              </button>
            </div>
          )}
        </>
      )}

      {/* Floating Cart Button */}
      {cartCount > 0 && (
        <button className="cart-fab" onClick={() => setCartOpen(true)}>
          <span className="cart-fab-icon">🛒</span>
          {/* key={cartCount} remounts the badge so the pop replays on change */}
          <span key={cartCount} className="cart-fab-count">{cartCount}</span>
          <span className="cart-fab-total">
            {formatPrice(calculateBill(cart, Number(restaurant?.tax_rate) || 0, effDiscount.rate, effDiscount.amount).total + cartDeliveryFee, currency)}
          </span>
        </button>
      )}

      {/* Call Waiter — dine-in only, one tap summons staff to this table */}
      {!isDeliveryMode && effectiveTable && (
        <>
        <button
          className="cart-fab"
          onClick={handleCallWaiter}
          disabled={callingWaiter || waiterCalled}
          style={{
            bottom: cartCount > 0 ? 92 : 20,
            background: waiterCalled ? "#27ae60" : "#F59E0B",
            opacity: callingWaiter ? 0.6 : 1,
            // Clear white ring + strong colour-matched shadow so the button
            // reads as a distinct floating action, never part of a dish card.
            border: "2px solid rgba(255,255,255,0.95)",
            boxShadow: waiterCalled
              ? "0 8px 30px rgba(39,174,96,0.55)"
              : "0 8px 30px rgba(255,107,53,0.55)",
          }}
          title="Call a waiter to your table"
        >
          <span className="cart-fab-icon">🙋</span>
          <span style={{ fontSize: 14, fontWeight: 700 }}>
            {waiterCalled ? "Waiter is on the way ✓" : callingWaiter ? "Calling…" : "Call Waiter"}
          </span>
        </button>
        {waiterCallError && (
          <div
            style={{
              position: "fixed",
              right: 16,
              bottom: cartCount > 0 ? 160 : 88,
              zIndex: 60,
              background: "#fff",
              color: "#E74C3C",
              fontSize: 13,
              fontWeight: 700,
              padding: "8px 12px",
              borderRadius: 10,
              boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
            }}
          >
            Couldn&apos;t reach the waiter — tap to try again.
          </div>
        )}
      </>
      )}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onAdd={addToCart}
        onRemove={removeFromCart}
        onUpdateNotes={updateNotes}
        onPlaceOrder={placeOrder}
        placing={placingOrder}
        restaurant={restaurant}
        deliveryFee={cartDeliveryFee}
        isDelivery={isDeliveryMode}
      />

      {/* Payment Overlay */}
      {paymentStage && (
        <div className="payment-overlay">
          <div className="payment-sheet">
            <div className="payment-sheet-handle" />
            {restaurant && (
              <div className="payment-restaurant">
                <RestaurantLogo restaurant={restaurant} size={32} />
                <span className="payment-restaurant-name">{restaurant.name}</span>
              </div>
            )}

            {/* BILL STAGE */}
            {paymentStage === "bill" && (
              <>
                <div className="payment-sheet-title">Your Bill</div>
                <div className="payment-sheet-subtitle">
                  {isDeliveryMode ? (
                    <span className="bill-table-badge">🛵 Home Delivery — {deliveryInfo.name}</span>
                  ) : (
                    <span className="bill-table-badge">Table {effectiveTable}</span>
                  )}
                </div>
                <div className="bill-items">
                  {allOrderItems.map((item, i) => (
                    <div key={i} className="bill-item">
                      <span className="bill-item-name">{item.name} ×{item.quantity}</span>
                      <span className="bill-item-price">
                        {item.original_price > item.price ? (
                          <><s className="price-was">{formatPrice(item.original_price * item.quantity, currency)}</s>{" "}</>
                        ) : null}
                        {formatPrice(item.price * item.quantity, currency)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="bill-summary">
                  <div className="bill-row">
                    <span>Subtotal</span>
                    <span>{formatPrice(billSubtotal, currency)}</span>
                  </div>
                  {billDiscount > 0 && (
                    <div className="bill-row">
                      <span>Discount{activeOrders.some((o) => o.promo_applied) ? " (Promo 🎉)" : ""}</span>
                      <span>−{formatPrice(billDiscount, currency)}</span>
                    </div>
                  )}
                  {billManualDiscount > 0 && (
                    <div className="bill-row">
                      <span>Extra Discount</span>
                      <span>−{formatPrice(billManualDiscount, currency)}</span>
                    </div>
                  )}
                  {billTax > 0 && (
                    <div className="bill-row">
                      <span>Tax</span>
                      <span>{formatPrice(billTax, currency)}</span>
                    </div>
                  )}
                  {billDeliveryFee > 0 && (
                    <div className="bill-row">
                      <span>🛵 Delivery fee</span>
                      <span>{formatPrice(billDeliveryFee, currency)}</span>
                    </div>
                  )}
                  {activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0) > 0 && (
                    <div className="bill-row">
                      <span>Already paid</span>
                      <span>−{formatPrice(activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0), currency)}</span>
                    </div>
                  )}
                </div>

                {/* Tip + bill split */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                    <span>💝 Tip</span>
                    <input
                      type="number" min="0" step="10"
                      value={tipAmount}
                      onChange={(e) => setTipAmount(Math.max(0, Number(e.target.value) || 0))}
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--color-border)", fontSize: 15 }}
                      placeholder="0"
                    />
                    <span style={{ color: "var(--color-muted)" }}>{currency}</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                    <span>👥 Split bill equally</span>
                    <select
                      value={splitCount}
                      onChange={(e) => setSplitCount(Number(e.target.value))}
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--color-border)", fontSize: 15 }}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>{n === 1 ? "No split — pay full bill" : `${n} people`}</option>
                      ))}
                    </select>
                  </label>
                  {splitCount > 1 && (
                    <div style={{ fontSize: 14, background: "var(--color-surface-muted)", borderRadius: 8, padding: "8px 10px" }}>
                      Each person pays <strong>{formatPrice((orderTotal + tipAmount - activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0)) / splitCount, currency)}</strong>
                      {" "}(bill {formatPrice(orderTotal + tipAmount, currency)} ÷ {splitCount})
                    </div>
                  )}
                </div>

                <div className="bill-total">
                  <span>{splitCount > 1 ? "Your share" : "Total"}</span>
                  <span>{formatPrice(splitCount > 1 ? (orderTotal + tipAmount - activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0)) / splitCount : orderTotal + tipAmount - activeOrders.reduce((s, o) => s + getOrderPayable(o).amountPaid, 0), currency)}</span>
                </div>
                <button
                  className="btn-pay-now"
                  style={{ marginTop: 16 }}
                  onClick={() => setPaymentStage("pay")}
                >
                  Proceed to Pay →
                </button>
                <button
                  className="btn-secondary"
                  style={{ width: "100%", marginTop: 12 }}
                  onClick={closePayment}
                >
                  Cancel
                </button>
              </>
            )}

            {/* PAY STAGE */}
            {paymentStage === "pay" && (
              <>
                <div className="payment-sheet-title">Choose Payment</div>
                {!activeMethod ? (
                  <>
                    <div className="payment-sheet-subtitle">
                      Online payment isn't set up for this restaurant yet.
                    </div>
                    <div className="payment-status-screen">
                      <span className="payment-status-icon">💵</span>
                      <div className="payment-status-title">Please pay at the counter</div>
                      <div className="payment-status-desc">
                        Your bill is {formatPrice(orderTotal, currency)}. The cash
                        counter will take your payment and mark the order paid.
                      </div>
                      <button
                        className="btn-pay-now"
                        onClick={closePayment}
                        style={{ maxWidth: 280, margin: "0 auto" }}
                      >
                        Done
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="payment-sheet-subtitle">
                      Send {formatPrice(orderTotal, currency)} using any method below
                    </div>

                    {/* Method selector — only configured methods */}
                    <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                      {configuredMethods.map((key) => (
                        <button
                          key={key}
                          className={`method-btn ${activeMethodKey === key ? "active" : ""}`}
                          onClick={() => setSelectedMethod(key)}
                          style={{ flex: 1, padding: "10px 6px", fontSize: 12 }}
                        >
                          {PAYMENT_DETAILS[key].icon} {PAYMENT_DETAILS[key].name}
                        </button>
                      ))}
                    </div>

                    <div className="payment-methods">
                      <div className="payment-method-card">
                        <div className="payment-method-header">
                          <span className="payment-method-icon">{activeMethod.icon}</span>
                          <span className="payment-method-name">{activeMethod.name}</span>
                        </div>
                        <div className="payment-method-detail">{activeMethod.detail}</div>
                        <div className="payment-method-number">{activeMethod.number}</div>
                        <div className="payment-method-detail" style={{ marginTop: 8 }}>
                          Account Name: <strong>{activeMethod.accountName}</strong>
                        </div>
                        <QrCode
                          value={activeMethod.number}
                          size={160}
                          alt={`${activeMethod.name} payment QR code`}
                          className="payment-qr"
                        />
                        <div style={{ textAlign: "center", fontSize: 11, color: "var(--color-muted)", marginTop: 8 }}>
                          Scan to copy the account number, or use the number above
                        </div>
                      </div>
                    </div>

                    <div className="upload-section">
                      <h4>Upload Payment Screenshot</h4>
                      <div
                        className="file-upload-area"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleProofFileChange}
                          style={{ display: "none" }}
                        />
                        <div className="file-upload-icon">📸</div>
                        {proofFile ? (
                          <div className="file-upload-text">✅ {proofFile.name}</div>
                        ) : (
                          <div className="file-upload-text">Tap to upload screenshot</div>
                        )}
                      </div>
                      {proofPreview && (
                        <img src={proofPreview} alt="Payment proof" className="file-preview" />
                      )}
                    </div>

                    {paymentError && <div className="error-banner">{paymentError}</div>}

                    <button
                      className="btn-pay-now"
                      onClick={handleSubmitPayment}
                      disabled={uploading}
                      style={{ marginBottom: 12 }}
                    >
                      {uploading ? <span className="spinner-sm" /> : "✓ Confirm Payment"}
                    </button>
                    {isDeliveryMode && (
                      <>
                        <div style={{ textAlign: "center", margin: "4px 0 12px", color: "var(--color-muted)", fontSize: 13 }}>— or —</div>
                        <button
                          className="btn-secondary"
                          style={{ width: "100%", marginBottom: 12 }}
                          onClick={() => setPaymentStage("cod")}
                        >
                          💵 Cash on Delivery
                        </button>
                      </>
                    )}
                    <button
                      className="btn-secondary"
                      style={{ width: "100%" }}
                      onClick={() => setPaymentStage("bill")}
                    >
                      ← Back
                    </button>
                  </>
                )}
              </>
            )}

            {/* CASH ON DELIVERY STAGE */}
            {paymentStage === "cod" && (
              <div className="payment-status-screen">
                <span className="payment-status-icon">💵</span>
                <div className="payment-status-title">Cash on Delivery</div>
                <div className="payment-status-desc">
                  Your order is confirmed. Please pay {formatPrice(orderTotal, currency)} in cash when your food arrives.
                </div>
                <button
                  className="btn-pay-now"
                  onClick={closePayment}
                  style={{ maxWidth: 280, margin: "0 auto" }}
                >
                  Done
                </button>
              </div>
            )}

            {/* WAITING STAGE */}
            {paymentStage === "waiting" && (
              <div className="payment-status-screen">
                <div className="payment-spinner" />
                <div className="payment-status-title">Awaiting Verification</div>
                <div className="payment-status-desc">
                  Your payment proof has been submitted. Staff will verify it shortly.
                  This page will update automatically.
                </div>
                <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                  Please keep this screen open
                </div>
              </div>
            )}

            {/* VERIFIED STAGE */}
            {paymentStage === "verified" && (
              <div className="payment-status-screen">
                <span className="payment-status-icon">✅</span>
                <div className="payment-status-title">Payment Verified!</div>
                <div className="payment-status-desc">
                  Your payment has been confirmed. Thank you for dining with us!
                </div>
                {receiptOrder && (
                  <button
                    className="btn-pay-now"
                    onClick={() => setShowReceipt(true)}
                    style={{ maxWidth: 280, margin: "14px auto 0" }}
                  >
                    🧾 Download Receipt
                  </button>
                )}
                {/* Rate your visit — 1–5 stars + an optional note */}
                {!ratingSent ? (
                  <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "var(--color-surface-muted)", width: "100%", maxWidth: 340 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>How was your visit?</div>
                    <div style={{ display: "flex", gap: 4, justifyContent: "center", marginBottom: 10 }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          onClick={() => setRating(s)}
                          style={{ background: "none", border: "none", fontSize: 32, cursor: "pointer", padding: 2, color: s <= rating ? "#F59E0B" : "#ccc" }}
                          aria-label={`${s} star${s > 1 ? "s" : ""}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                    <input
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      placeholder="Tell us more (optional)"
                      style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--color-border)", fontSize: 14, marginBottom: 10, boxSizing: "border-box" }}
                    />
                    <button
                      className="btn-pay-now"
                      onClick={handleSubmitRating}
                      disabled={!rating || ratingBusy}
                      style={{ maxWidth: "100%", opacity: !rating ? 0.5 : 1 }}
                    >
                      {ratingBusy ? "Sending…" : "Submit rating"}
                    </button>
                  </div>
                ) : (
                  <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "var(--color-surface-muted)", width: "100%", maxWidth: 340 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>Thank you for rating us! ⭐</div>
                    {restaurant?.review_url && (
                      <a
                        href={restaurant.review_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-pay-now"
                        style={{ display: "block", marginTop: 12, textAlign: "center", textDecoration: "none" }}
                      >
                        ⭐ Leave a public review
                      </a>
                    )}
                  </div>
                )}
                <button
                  className="btn-pay-now"
                  onClick={closePayment}
                  style={{ maxWidth: 280, margin: "0 auto", marginTop: 14 }}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer receipt: opens the bill slip after verification. The
          Print button saves it as a PDF (download) on the phone. No staff
          controls — actor/discountActor are null for customers. */}
      {showReceipt && receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          restaurantId={restaurantId}
          restaurantName={restaurant?.name || ""}
          restaurantLogo={restaurant?.logo_url || ""}
          restaurantAddress={restaurant?.address || ""}
          deliveryPhone={restaurant?.delivery_phone || ""}
          complaintsPhone={restaurant?.complaints_phone || ""}
          currency={currency}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}

function CustomerSkeleton() {
  return (
    <div className="customer-app skeleton-loading">
      <div className="skeleton-header" />
      <div className="skeleton-nav" />
      <div className="skeleton-grid">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="skeleton-card" />
        ))}
      </div>
    </div>
  );
}
