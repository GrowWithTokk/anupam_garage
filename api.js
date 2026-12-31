import { supabaseConfig } from "./config.js";

const sessionKey = "anupamGarageAdminSession";
const configurationError = getConfigurationError();
const configured = !configurationError;

function requireConfig() {
  if (configurationError) throw new Error(configurationError);
}

function getConfigurationError() {
  const url = typeof supabaseConfig.url === "string" ? supabaseConfig.url.trim() : "";
  const key = typeof supabaseConfig.anonKey === "string" ? supabaseConfig.anonKey.trim() : "";
  if (!url || !key) {
    return "Supabase setup is incomplete. Put the project URL and publishable/anon key in config.js (not SETUP.md).";
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return "Supabase URL is invalid. Copy the full HTTPS Project URL from Supabase Settings → API.";
  }
  if (parsedUrl.protocol !== "https:" || !parsedUrl.hostname || parsedUrl.pathname !== "/" || parsedUrl.search || parsedUrl.hash) {
    return "Supabase URL must be the full HTTPS Project URL from Supabase Settings → API.";
  }

  if (isServiceRoleKey(key)) {
    return "A secret/service-role key cannot be used in the browser. Use the publishable/anon key in config.js.";
  }
  return "";
}

function isServiceRoleKey(key) {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(normalized));
    return claims.role === "service_role";
  } catch {
    return false;
  }
}

function storedSession() {
  try {
    return JSON.parse(localStorage.getItem(sessionKey) || "null");
  } catch {
    return null;
  }
}

async function request(path, { method = "GET", body, token, prefer } = {}) {
  requireConfig();
  const headers = {
    apikey: supabaseConfig.anonKey,
    Authorization: `Bearer ${token || supabaseConfig.anonKey}`
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(`${supabaseConfig.url.replace(/\/+$/, "")}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message = data && (data.message || data.msg || data.error_description || data.error);
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return data;
}

function adminToken() {
  const session = storedSession();
  if (!session?.access_token) throw new Error("Please sign in again.");
  if (session.expires_at && Date.now() >= session.expires_at * 1000) {
    localStorage.removeItem(sessionKey);
    throw new Error("Your admin session expired. Please sign in again.");
  }
  return session.access_token;
}

async function assertAdmin(token) {
  const session = storedSession();
  const rows = await request(
    `/rest/v1/garage_admin_users?select=user_id&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`,
    { token }
  );
  if (!Array.isArray(rows) || rows.length !== 1) {
    localStorage.removeItem(sessionKey);
    throw new Error("This account is not authorized as a garage admin.");
  }
}

export const garageApi = {
  configured,

  async submitGreeting(name) {
    return request("/rest/v1/garage_visitor_greetings", {
      method: "POST",
      body: { name: name.trim() },
      prefer: "return=minimal"
    });
  },

  async submitBooking(booking) {
    return request("/rest/v1/garage_bookings", {
      method: "POST",
      body: {
        customer_name: booking.name.trim(),
        phone: booking.phone.trim(),
        vehicle: booking.vehicle.trim(),
        service: booking.service,
        preferred_date: booking.date,
        status: "new"
      },
      prefer: "return=minimal"
    });
  },

  async getShopSettings() {
    const rows = await request("/rest/v1/garage_shop_settings?select=is_open,address,map_url&id=eq.main&limit=1");
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Shop details are not set up yet.");
    return rows[0];
  },

  async listPublicProducts() {
    const rows = await request("/rest/v1/garage_products?select=id,name,category,price,original_price,badge,image_url,image_alt,stock_quantity,sort_order&is_listed=eq.true&order=sort_order.asc");
    if (!Array.isArray(rows)) throw new Error("Could not read shop product availability.");
    return rows;
  },

  async signIn(email, password) {
    const result = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email, password }
    });
    const session = {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + result.expires_in,
      user: result.user
    };
    localStorage.setItem(sessionKey, JSON.stringify(session));
    try {
      await assertAdmin(session.access_token);
    } catch (error) {
      localStorage.removeItem(sessionKey);
      throw error;
    }
    return session.user;
  },

  async currentAdmin() {
    requireConfig();
    const token = adminToken();
    await assertAdmin(token);
    return storedSession().user;
  },

  async listAdminData(table, limit = 100) {
    if (!["garage_bookings", "garage_visitor_greetings", "garage_products"].includes(table)) {
      throw new Error("Unknown admin data collection.");
    }
    const token = adminToken();
    await assertAdmin(token);
    const orderBy = "created_at.desc";
    return request(`/rest/v1/${table}?select=*&order=${orderBy}&limit=${limit}`, { token });
  },

  async updateProductStock(id, stockQuantity) {
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 1000000) {
      throw new Error("Stock quantity must be a whole number from 0 to 1,000,000.");
    }
    const token = adminToken();
    await assertAdmin(token);
    return request(`/rest/v1/garage_products?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      token,
      body: { stock_quantity: stockQuantity, updated_at: new Date().toISOString() },
      prefer: "return=minimal"
    });
  },

  async addProduct(product) {
    const token = adminToken();
    await assertAdmin(token);
    const slug = product.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      || `product-${Date.now()}`;
    return request("/rest/v1/garage_products", {
      method: "POST",
      token,
      body: {
        slug,
        name: product.name.trim(),
        category: product.category.trim(),
        price: Number(product.price),
        original_price: product.originalPrice ? Number(product.originalPrice) : null,
        badge: product.badge.trim() || null,
        image_url: product.imageUrl.trim(),
        image_alt: product.imageAlt.trim() || product.name.trim(),
        stock_quantity: Number(product.stockQuantity),
        sort_order: 100,
        is_listed: true
      },
      prefer: "return=minimal"
    });
  },

  async updateShopSettings(settings) {
    const token = adminToken();
    await assertAdmin(token);
    return request("/rest/v1/garage_shop_settings?id=eq.main", {
      method: "PATCH",
      token,
      body: {
        is_open: Boolean(settings.isOpen),
        address: settings.address.trim(),
        map_url: settings.mapUrl.trim(),
        updated_at: new Date().toISOString()
      },
      prefer: "return=minimal"
    });
  },

  async updateStatus(table, id, status) {
    if (table !== "garage_bookings" || !["new", "contacted", "completed", "cancelled"].includes(status)) {
      throw new Error("Invalid status update.");
    }
    const token = adminToken();
    await assertAdmin(token);
    return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      token,
      body: { status, updated_at: new Date().toISOString() },
      prefer: "return=minimal"
    });
  },

  async signOut() {
    const session = storedSession();
    localStorage.removeItem(sessionKey);
    if (session?.access_token && configured) {
      await request("/auth/v1/logout", { method: "POST", token: session.access_token });
    }
  }
};
