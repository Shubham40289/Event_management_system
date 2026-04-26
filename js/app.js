import { categories } from "./data.js";
import {
  clearPendingBooking,
  createBooking,
  createEvent,
  getBookedSeats,
  getBookingById,
  getEventById,
  getEvents,
  getLatestBooking,
  getPendingBooking,
  getTheme,
  getWishlist,
  removeEvent,
  setPendingBooking,
  setTheme,
  toggleWishlist
} from "./storage.js";
import { renderQRCode } from "./vendor/qr-code.js";

document.addEventListener("DOMContentLoaded", async () => {
  applyTheme();
  bindThemeToggle();
  bindMobileNav();
  bindPageTransitions();
  updateWishlistCount();
  populateCategorySelects();

  const routes = {
    home: initHomePage,
    events: initEventsPage,
    details: initDetailsPage,
    seats: initSeatsPage,
    checkout: initCheckoutPage,
    confirmation: initConfirmationPage,
    admin: initAdminPage
  };

  try {
    await routes[document.body.dataset.page]?.();
  } catch (error) {
    const main = document.querySelector("main");
    if (main) {
      main.insertAdjacentHTML("afterbegin", `<div class="error-state"><h2>Something went wrong</h2><p>${error.message}</p></div>`);
    }
  }
});

function applyTheme() {
  const theme = getTheme();
  document.body.classList.toggle("light-mode", theme === "light");
  const button = document.getElementById("themeToggle");
  if (button) button.textContent = document.body.classList.contains("light-mode") ? "Dark mode" : "Light mode";
}

function bindThemeToggle() {
  document.getElementById("themeToggle")?.addEventListener("click", () => {
    const next = document.body.classList.contains("light-mode") ? "dark" : "light";
    setTheme(next);
    applyTheme();
  });
}

function bindMobileNav() {
  document.querySelector(".mobile-nav-toggle")?.addEventListener("click", () => {
    document.body.classList.toggle("nav-open");
  });
}

function bindPageTransitions() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.hash && url.pathname === window.location.pathname) return;
    document.body.classList.add("is-transitioning");
  });
}

function populateCategorySelects() {
  document.querySelectorAll("#heroCategory, #categoryFilter, #adminCategory").forEach((select) => {
    if (!select || select.dataset.ready === "true") return;
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category.name;
      option.textContent = category.name;
      select.appendChild(option);
    });
    select.dataset.ready = "true";
  });
}

function updateWishlistCount() {
  const count = getWishlist().length;
  document.querySelectorAll("#wishlistCount, #heroWishlistCount").forEach((node) => {
    node.textContent = String(count);
  });
}

function currency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(date));
}

function buildQuery(path, params) {
  const url = new URL(path, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  return `${url.pathname}${url.search}`;
}

async function isFastFilling(eventId) {
  const booked = await getBookedSeats(eventId);
  return 80 - booked.length <= 20;
}

function attachWishlistHandlers(scope = document) {
  scope.querySelectorAll("[data-wishlist]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = toggleWishlist(button.dataset.wishlist);
      button.classList.toggle("active", next.includes(button.dataset.wishlist));
      button.textContent = next.includes(button.dataset.wishlist) ? "♥" : "♡";
      updateWishlistCount();
    });
  });
}

async function eventCardTemplate(event) {
  const saved = getWishlist().includes(event.id);
  const fast = await isFastFilling(event.id);
  return `
    <article class="event-card">
      <img src="${event.image}" alt="${event.title}" />
      <div class="event-card-content">
        <div class="event-card-actions">
          <span class="tiny-tag">${event.category}</span>
          <button class="wishlist-button ${saved ? "active" : ""}" data-wishlist="${event.id}" aria-label="Save ${event.title}">
            ${saved ? "♥" : "♡"}
          </button>
        </div>
        <h3>${event.title}</h3>
        <div class="event-card-meta">
          <span>${formatDate(event.date)} • ${event.time}</span>
          <span>${event.location}</span>
        </div>
        <p class="muted-copy">${event.venue}</p>
        <div class="price-tag">
          <strong>${currency(event.price)}</strong>
          ${fast ? '<span class="tiny-tag">Seats filling fast</span>' : '<span class="tiny-tag">Popular pick</span>'}
        </div>
        <div class="event-card-actions">
          <a class="ghost-button" href="/event-details.html?id=${event.id}">View details</a>
          <a class="primary-button" href="/seats.html?id=${event.id}">Book now</a>
        </div>
      </div>
    </article>
  `;
}

async function renderCards(events, container) {
  container.innerHTML = (await Promise.all(events.map((event) => eventCardTemplate(event)))).join("");
  attachWishlistHandlers(container);
}

async function initHomePage() {
  const events = await getEvents();
  document.getElementById("heroEventCount").textContent = String(events.length);
  document.getElementById("categoriesGrid").innerHTML = categories.map((category) => `
    <article class="category-card" style="--category-accent:${category.accent}">
      <span class="eyebrow">${category.name}</span>
      <h3>${category.name}</h3>
      <p class="muted-copy">${category.copy}</p>
      <a class="text-link" href="${buildQuery("/events.html", { category: category.name })}">Browse ${category.name}</a>
    </article>
  `).join("");
  await renderCards(events.sort((a, b) => b.popularity - a.popularity).slice(0, 3), document.getElementById("featuredEvents"));

  document.getElementById("heroSearchForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    window.location.href = buildQuery("/events.html", {
      q: document.getElementById("heroQuery").value.trim(),
      category: document.getElementById("heroCategory").value,
      location: document.getElementById("heroLocation").value.trim()
    });
  });
}

async function initEventsPage() {
  const elements = {
    search: document.getElementById("searchInput"),
    category: document.getElementById("categoryFilter"),
    date: document.getElementById("dateFilter"),
    price: document.getElementById("priceFilter"),
    sort: document.getElementById("sortFilter"),
    grid: document.getElementById("eventsGrid"),
    count: document.getElementById("resultsCount"),
    fast: document.getElementById("fastFillingCount"),
    label: document.getElementById("resultsLabel"),
    reset: document.getElementById("resetFilters")
  };

  const params = new URLSearchParams(window.location.search);
  elements.search.value = [params.get("q"), params.get("location")].filter(Boolean).join(" ");
  elements.category.value = params.get("category") || "";
  elements.date.value = params.get("date") || "";

  async function renderEvents() {
    let events = await getEvents();
    const query = elements.search.value.trim().toLowerCase();
    const category = elements.category.value;
    const date = elements.date.value;
    const price = elements.price.value;
    const sort = elements.sort.value;

    events = events.filter((event) => {
      const matchesQuery =
        !query ||
        `${event.title} ${event.location} ${event.category} ${event.venue}`.toLowerCase().includes(query);
      const matchesCategory = !category || event.category === category;
      const matchesDate = !date || event.date === date;
      const matchesPrice = !price || (() => {
        const [min, max] = price.split("-").map(Number);
        return event.price >= min && event.price <= max;
      })();
      return matchesQuery && matchesCategory && matchesDate && matchesPrice;
    });

    events = [...events].sort((a, b) => {
      if (sort === "latest") return new Date(a.date) - new Date(b.date);
      if (sort === "price-low") return a.price - b.price;
      if (sort === "price-high") return b.price - a.price;
      return b.popularity - a.popularity;
    });

    const fastList = await Promise.all(events.map((event) => isFastFilling(event.id)));
    elements.count.textContent = String(events.length);
    elements.fast.textContent = String(fastList.filter(Boolean).length);
    elements.label.textContent = events.length ? `Showing ${events.length} event${events.length > 1 ? "s" : ""}` : "No events match your filters";

    if (!events.length) {
      elements.grid.innerHTML = `<div class="empty-state"><h3>No matching events</h3><p>Try adjusting your date, category, or budget filters.</p></div>`;
      return;
    }

    await renderCards(events, elements.grid);
  }

  [elements.search, elements.category, elements.date, elements.price, elements.sort].forEach((field) => {
    field.addEventListener(field.tagName === "INPUT" ? "input" : "change", () => renderEvents());
  });

  elements.reset.addEventListener("click", () => {
    elements.search.value = "";
    elements.category.value = "";
    elements.date.value = "";
    elements.price.value = "";
    elements.sort.value = "popular";
    renderEvents();
  });

  await renderEvents();
}

async function initDetailsPage() {
  const event = await getEventById(new URLSearchParams(window.location.search).get("id"));
  const fast = await isFastFilling(event.id);
  const mount = document.getElementById("eventDetailsPage");
  mount.innerHTML = `
    <section class="details-layout">
      <div class="details-banner glass-panel banner-image">
        <img src="${event.image}" alt="${event.title}" />
      </div>
      <div class="details-content glass-panel">
        <div class="details-topline">
          <span class="status-badge">${event.category}</span>
          <span class="tiny-tag">${fast ? "Seats filling fast" : "Booking open"}</span>
        </div>
        <div class="details-copy">
          <span class="eyebrow">${event.location}</span>
          <h1>${event.title}</h1>
          <p class="muted-copy">${event.description}</p>
        </div>
        <div class="info-grid">
          <article class="info-chip"><span>Date</span><strong>${formatDate(event.date)}</strong></article>
          <article class="info-chip"><span>Time</span><strong>${event.time}</strong></article>
          <article class="info-chip"><span>Venue</span><strong>${event.venue}</strong></article>
          <article class="info-chip"><span>Ticket price</span><strong>${currency(event.price)}</strong></article>
        </div>
        <div>
          <span class="eyebrow">Countdown to event</span>
          <div class="countdown-box" id="countdown"></div>
        </div>
        <div class="event-card-actions">
          <button class="secondary-button" type="button" id="detailWishlist">${getWishlist().includes(event.id) ? "Saved to wishlist" : "Save to wishlist"}</button>
          <a class="primary-button" href="/seats.html?id=${event.id}">Book now</a>
        </div>
      </div>
    </section>
  `;

  const countdown = document.getElementById("countdown");
  const target = new Date(`${event.date}T${event.time}:00`);
  const updateCountdown = () => {
    const diff = Math.max(target - new Date(), 0);
    const units = {
      Days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      Hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
      Mins: Math.floor((diff / (1000 * 60)) % 60),
      Secs: Math.floor((diff / 1000) % 60)
    };
    countdown.innerHTML = Object.entries(units)
      .map(([label, value]) => `<article><strong>${String(value).padStart(2, "0")}</strong><span>${label}</span></article>`)
      .join("");
  };
  updateCountdown();
  setInterval(updateCountdown, 1000);

  document.getElementById("detailWishlist").addEventListener("click", () => {
    const next = toggleWishlist(event.id);
    updateWishlistCount();
    document.getElementById("detailWishlist").textContent = next.includes(event.id) ? "Saved to wishlist" : "Save to wishlist";
  });
}

async function initSeatsPage() {
  const event = await getEventById(new URLSearchParams(window.location.search).get("id"));
  const mount = document.getElementById("seatBookingPage");
  const rows = "ABCDEFGH".split("");
  const selected = new Set();

  mount.innerHTML = `
    <section class="seat-layout">
      <div class="seat-board glass-panel">
        <div>
          <span class="eyebrow">Seat booking</span>
          <h1>${event.title}</h1>
          <p class="muted-copy">${formatDate(event.date)} • ${event.time} • ${event.venue}</p>
        </div>
        <div class="seat-legend">
          <span>Available</span>
          <span>Selected</span>
          <span>Booked</span>
        </div>
        <div class="screen">Stage / Screen View</div>
        <div class="seat-grid" id="seatGrid"></div>
      </div>
      <aside class="seat-summary glass-panel">
        <div>
          <span class="eyebrow">Booking summary</span>
          <h2>${currency(event.price)} / seat</h2>
        </div>
        <div class="fast-indicator" id="fastIndicator"></div>
        <div>
          <span>Selected seats</span>
          <div class="selected-seats" id="selectedSeats">Choose your seats to continue.</div>
        </div>
        <div>
          <span>Total</span>
          <div class="total-price" id="seatTotal">${currency(0)}</div>
        </div>
        <p class="inline-note" id="remainingSeats"></p>
        <button class="primary-button" id="continueCheckout" disabled>Continue to checkout</button>
      </aside>
    </section>
  `;

  const seatGrid = document.getElementById("seatGrid");

  async function renderGrid() {
    const booked = await getBookedSeats(event.id);
    seatGrid.innerHTML = rows.map((row) => {
      const cells = Array.from({ length: 10 }, (_, index) => {
        const seatId = `${row}${index + 1}`;
        const state = booked.includes(seatId) ? "booked" : selected.has(seatId) ? "selected" : "available";
        return `<button class="seat ${state}" data-seat="${seatId}" ${state === "booked" ? "disabled" : ""}>${index + 1}</button>`;
      }).join("");
      return `<div class="seat-row"><span class="row-label">${row}</span>${cells}</div>`;
    }).join("");

    const remaining = 80 - booked.length;
    document.getElementById("remainingSeats").textContent = `${remaining} seats remaining out of 80.`;
    document.getElementById("fastIndicator").textContent = remaining <= 20 ? "Seats filling fast for this event." : "Availability is healthy right now.";

    seatGrid.querySelectorAll(".seat.available, .seat.selected").forEach((button) => {
      button.addEventListener("click", async () => {
        const seatId = button.dataset.seat;
        if (selected.has(seatId)) selected.delete(seatId);
        else selected.add(seatId);
        await renderGrid();
        renderSummary();
      });
    });
  }

  function renderSummary() {
    const seats = [...selected].sort();
    document.getElementById("selectedSeats").textContent = seats.length ? seats.join(", ") : "Choose your seats to continue.";
    document.getElementById("seatTotal").textContent = currency(seats.length * event.price);
    document.getElementById("continueCheckout").disabled = seats.length === 0;
  }

  await renderGrid();
  renderSummary();

  document.getElementById("continueCheckout").addEventListener("click", () => {
    setPendingBooking({
      eventId: event.id,
      seats: [...selected].sort(),
      total: [...selected].length * event.price
    });
    window.location.href = "/checkout.html";
  });
}

async function initCheckoutPage() {
  const pending = getPendingBooking();
  const mount = document.getElementById("checkoutPage");
  if (!pending) {
    mount.innerHTML = `<div class="empty-state"><h2>No seats selected yet</h2><p>Choose an event and select your seats before heading to checkout.</p><a class="primary-button" href="/events.html">Browse events</a></div>`;
    return;
  }

  const event = await getEventById(pending.eventId);
  mount.innerHTML = `
    <section class="checkout-layout">
      <div class="checkout-form-card glass-panel">
        <div class="section-headline compact">
          <div><span class="eyebrow">Checkout</span><h1>Secure your booking</h1></div>
        </div>
        <form class="checkout-form" id="checkoutForm">
          <label><span>Full name</span><input type="text" name="name" required placeholder="Shubham Jangir" /></label>
          <label><span>Email address</span><input type="email" name="email" required placeholder="you@example.com" /></label>
          <label><span>Phone number</span><input type="tel" name="phone" required placeholder="+91 98765 43210" /></label>
          <button class="primary-button" type="submit">Confirm booking</button>
        </form>
      </div>
      <aside class="checkout-summary-card glass-panel">
        <div class="section-headline compact">
          <div><span class="eyebrow">Summary</span><h2>${event.title}</h2></div>
        </div>
        <div class="summary-line"><span>Date</span><strong>${formatDate(event.date)} • ${event.time}</strong></div>
        <div class="summary-line"><span>Venue</span><strong>${event.venue}</strong></div>
        <div class="summary-line"><span>Seats</span><strong>${pending.seats.join(", ")}</strong></div>
        <div class="summary-line"><span>Price per seat</span><strong>${currency(event.price)}</strong></div>
        <div class="summary-line"><span>Total</span><strong>${currency(pending.total)}</strong></div>
      </aside>
    </section>
  `;

  document.getElementById("checkoutForm").addEventListener("submit", async (submitEvent) => {
    submitEvent.preventDefault();
    try {
      const formData = new FormData(submitEvent.currentTarget);
      const booking = await createBooking({
        eventId: pending.eventId,
        seats: pending.seats,
        customer: Object.fromEntries(formData.entries())
      });
      window.location.href = `/confirmation.html?id=${booking.id}`;
    } catch (error) {
      alert(error.message);
    }
  });
}

async function initConfirmationPage() {
  const params = new URLSearchParams(window.location.search);
  const booking = params.get("id") ? await getBookingById(params.get("id")) : getLatestBooking();
  const mount = document.getElementById("confirmationPage");
  if (!booking) {
    mount.innerHTML = `<div class="empty-state"><h2>No recent booking found</h2><p>Once you complete checkout, your ticket confirmation will appear here.</p><a class="primary-button" href="/events.html">Browse events</a></div>`;
    return;
  }

  mount.innerHTML = `
    <section class="confirmation-layout">
      <div class="ticket-card glass-panel">
        <div class="success-banner">
          <span class="eyebrow">Booking confirmed</span>
          <h1>Your ticket is ready</h1>
          <p class="muted-copy">A unique booking ID and ticket QR have been generated for entry.</p>
        </div>
        <div class="ticket-topline">
          <div><span>Ticket ID</span><div class="ticket-id">${booking.bookingId}</div></div>
          <div class="ticket-code" id="qrCode"></div>
        </div>
        <div class="ticket-meta">
          <article class="glass-subtle"><span>Event</span><strong>${booking.eventTitle}</strong></article>
          <article class="glass-subtle"><span>Seats</span><strong>${booking.seats.join(", ")}</strong></article>
          <article class="glass-subtle"><span>Total</span><strong>${currency(booking.total)}</strong></article>
        </div>
      </div>
      <aside class="info-card glass-panel">
        <div class="summary-line"><span>Name</span><strong>${booking.customer.name}</strong></div>
        <div class="summary-line"><span>Email</span><strong>${booking.customer.email}</strong></div>
        <div class="summary-line"><span>Date</span><strong>${formatDate(booking.date)} • ${booking.time}</strong></div>
        <div class="summary-line"><span>Venue</span><strong>${booking.venue}, ${booking.location}</strong></div>
        <div class="confirmation-actions">
          <a class="primary-button" href="/events.html">Book another</a>
          <button class="secondary-button" type="button" id="clearBooking">Clear ticket</button>
          <a class="ghost-button" href="/admin.html">Open admin</a>
        </div>
      </aside>
    </section>
  `;

  renderQRCode(document.getElementById("qrCode"), `${booking.bookingId}:${booking.eventTitle}:${booking.seats.join(",")}`);
  document.getElementById("clearBooking").addEventListener("click", () => {
    clearPendingBooking();
    localStorage.removeItem("pulsepass-latest-booking");
    window.location.href = "/events.html";
  });
}

async function initAdminPage() {
  const form = document.getElementById("adminForm");
  const list = document.getElementById("adminEventsList");

  async function renderAdminEvents() {
    const events = (await getEvents()).slice().reverse();
    list.innerHTML = events.map((event) => `
      <article class="admin-event-item">
        <img src="${event.image}" alt="${event.title}" />
        <div>
          <span class="eyebrow">${event.category}</span>
          <h3>${event.title}</h3>
          <p class="muted-copy">${formatDate(event.date)} • ${event.location} • ${currency(event.price)}</p>
        </div>
        <button class="secondary-button" type="button" data-delete-event="${event.id}">Delete</button>
      </article>
    `).join("");

    list.querySelectorAll("[data-delete-event]").forEach((button) => {
      button.addEventListener("click", async () => {
        await removeEvent(button.dataset.deleteEvent);
        await renderAdminEvents();
      });
    });
  }

  await renderAdminEvents();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());
    await createEvent({ ...payload, price: Number(payload.price) });
    form.reset();
    await renderAdminEvents();
  });
}
