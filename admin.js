import { garageApi } from "./api.js";

const loginPanel = document.getElementById("loginPanel");
const dashboardPanel = document.getElementById("dashboardPanel");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");

function showLogin(message = "") {
  loginPanel.hidden = false;
  dashboardPanel.hidden = true;
  loginError.textContent = message;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString("en-IN");
}

function statusControl(table, item) {
  const options = ["new", "contacted", "completed", "cancelled"]
    .map(status => `<option value="${status}" ${item.status === status ? "selected" : ""}>${status}</option>`)
    .join("");
  return `<select data-table="${table}" data-id="${escapeHtml(item.id)}" aria-label="Update status">${options}</select>`;
}

function renderList(element, items, renderItem, emptyMessage) {
  element.innerHTML = items.length ? items.map(renderItem).join("") : `<p class="admin-empty">${emptyMessage}</p>`;
}

async function loadDashboard() {
  const [bookings, greetings, products, settings] = await Promise.all([
    garageApi.listAdminData("garage_bookings"),
    garageApi.listAdminData("garage_visitor_greetings"),
    garageApi.listAdminData("garage_products"),
    garageApi.getShopSettings()
  ]);
  const settingsForm = document.getElementById("shopSettingsForm");
  settingsForm.elements.isOpen.checked = settings.is_open;
  settingsForm.elements.address.value = settings.address;
  settingsForm.elements.mapUrl.value = settings.map_url;
  renderList(document.getElementById("bookingsList"), bookings, item => `
    <article class="admin-item">
      <header><strong>${escapeHtml(item.customer_name)}</strong>${statusControl("garage_bookings", item)}</header>
      <p>${escapeHtml(item.phone)} · ${escapeHtml(item.vehicle)} · ${escapeHtml(item.service)}</p>
      <p>Preferred date: ${escapeHtml(item.preferred_date)}</p><time>${formatDate(item.created_at)}</time>
    </article>`, "No bookings yet.");
  renderList(document.getElementById("greetingsList"), greetings, item => `
    <article class="admin-item"><strong>${escapeHtml(item.name)}</strong><time>${formatDate(item.created_at)}</time></article>`,
  "No names were shared.");

  renderList(document.getElementById("productsList"), products, item => `
    <article class="admin-item inventory-item">
      <div><strong>${escapeHtml(item.name)}</strong><p>${escapeHtml(item.category)} · ₹${Number(item.price).toLocaleString("en-IN")}</p></div>
      <label>Stock at shop<input type="number" min="0" max="1000000" step="1" value="${Number(item.stock_quantity)}" data-stock-id="${escapeHtml(item.id)}" aria-label="Stock quantity for ${escapeHtml(item.name)}"></label>
      <button class="btn btn-outline save-stock" type="button" data-stock-id="${escapeHtml(item.id)}">Save stock</button>
    </article>`, "No products yet. Add the shop's products below.");

  dashboardPanel.querySelectorAll("select[data-table]").forEach(select => {
    select.addEventListener("change", async () => {
      select.disabled = true;
      try {
        await garageApi.updateStatus(select.dataset.table, select.dataset.id, select.value);
      } catch (error) {
        alert(`Could not update status: ${error.message}`);
        await loadDashboard();
      } finally {
        select.disabled = false;
      }
    });
  });

  dashboardPanel.querySelectorAll("button[data-stock-id]").forEach(button => {
    button.addEventListener("click", async () => {
      const input = dashboardPanel.querySelector(`input[data-stock-id="${CSS.escape(button.dataset.stockId)}"]`);
      const quantity = Number(input.value);
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000000) {
        input.setCustomValidity("Enter a whole number from 0 to 1,000,000.");
        input.reportValidity();
        return;
      }
      input.setCustomValidity("");
      button.disabled = true;
      try {
        await garageApi.updateProductStock(button.dataset.stockId, quantity);
        document.getElementById("shopSettingsStatus").textContent = "Product stock saved.";
      } catch (error) {
        document.getElementById("shopSettingsStatus").textContent = `Could not save stock: ${error.message}`;
      } finally {
        button.disabled = false;
      }
    });
  });
}

async function openDashboard(user) {
  loginPanel.hidden = true;
  dashboardPanel.hidden = false;
  const dashboardError = document.getElementById("dashboardError");
  dashboardError.hidden = true;
  document.getElementById("adminIdentity").textContent = `Signed in: ${user.email}`;
  try {
    await loadDashboard();
  } catch (error) {
    const message = error.message || "Unknown dashboard error.";
    dashboardError.textContent = /garage_shop_settings|garage_products|schema cache/i.test(message)
      ? "Admin sign-in worked, but the shop tables are missing from Supabase. Run database/migrations/002_shop_presence_and_inventory.sql in this project's Supabase SQL Editor, then reload this page."
      : `Signed in, but the dashboard could not load: ${message}`;
    dashboardError.hidden = false;
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const submitButton = loginForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  loginError.textContent = "Signing in…";
  try {
    const values = new FormData(loginForm);
    const user = await garageApi.signIn(values.get("email"), values.get("password"));
    await openDashboard(user);
  } catch (error) {
    showLogin(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("shopSettingsForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const status = document.getElementById("shopSettingsStatus");
  submitButton.disabled = true;
  status.textContent = "Saving…";
  try {
    await garageApi.updateShopSettings({
      isOpen: form.elements.isOpen.checked,
      address: form.elements.address.value,
      mapUrl: form.elements.mapUrl.value
    });
    status.textContent = "Shop status and location saved.";
  } catch (error) {
    status.textContent = `Could not save shop details: ${error.message}`;
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("addProductForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const status = document.getElementById("addProductStatus");
  const values = Object.fromEntries(new FormData(form).entries());
  submitButton.disabled = true;
  status.textContent = "Adding product…";
  try {
    await garageApi.addProduct(values);
    form.reset();
    form.elements.stockQuantity.value = "0";
    status.textContent = "Product added.";
    await loadDashboard();
  } catch (error) {
    status.textContent = `Could not add product: ${error.message}`;
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("signOutButton").addEventListener("click", async () => {
  try {
    await garageApi.signOut();
    showLogin("Signed out.");
  } catch (error) {
    showLogin(`Signed out locally; server sign-out failed: ${error.message}`);
  }
});

(async () => {
  try {
    await openDashboard(await garageApi.currentAdmin());
  } catch (error) {
    const isSignInRequired = error.message === "Please sign in again."
      || error.message === "Your admin session expired. Please sign in again.";
    showLogin(garageApi.configured && isSignInRequired ? "" : error.message);
  }
})();
