const KEYS = {
  wishlist: "pulsepass-wishlist",
  pending: "pulsepass-pending-booking",
  latest: "pulsepass-latest-booking",
  theme: "pulsepass-theme"
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function getTheme() {
  return localStorage.getItem(KEYS.theme) || "dark";
}

export function setTheme(theme) {
  localStorage.setItem(KEYS.theme, theme);
}

export async function getEvents() {
  return request("/api/events");
}

export async function getEventById(id) {
  return request(`/api/events/${id}`);
}

export async function createEvent(payload) {
  return request("/api/events", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function removeEvent(id) {
  return request(`/api/events/${id}`, { method: "DELETE" });
}

export function getWishlist() {
  return read(KEYS.wishlist, []);
}

export function toggleWishlist(id) {
  const wishlist = getWishlist();
  const next = wishlist.includes(id) ? wishlist.filter((item) => item !== id) : [...wishlist, id];
  write(KEYS.wishlist, next);
  return next;
}

export async function getBookedSeats(eventId) {
  const data = await request(`/api/events/${eventId}/booked-seats`);
  return data.seats || [];
}

export function setPendingBooking(pending) {
  write(KEYS.pending, pending);
}

export function getPendingBooking() {
  return read(KEYS.pending, null);
}

export function clearPendingBooking() {
  localStorage.removeItem(KEYS.pending);
}

export async function createBooking({ eventId, seats, customer }) {
  const booking = await request("/api/bookings", {
    method: "POST",
    body: JSON.stringify({ eventId, seats, customer })
  });
  write(KEYS.latest, booking);
  clearPendingBooking();
  return booking;
}

export async function getBookingById(id) {
  return request(`/api/bookings/${id}`);
}

export function getLatestBooking() {
  return read(KEYS.latest, null);
}
