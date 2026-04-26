import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import Booking from "./models/Booking.js";
import Event from "./models/Event.js";
import { seedEvents } from "./data/seedEvents.js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8787);
const mongoUri = process.env.MONGODB_URI;

app.use(cors());
app.use(express.json());

function toClientEvent(event) {
  return {
    id: event._id.toString(),
    title: event.title,
    category: event.category,
    date: event.date,
    time: event.time,
    location: event.location,
    venue: event.venue,
    price: event.price,
    popularity: event.popularity,
    image: event.image,
    description: event.description
  };
}

function seededBookedSeats(eventId) {
  const rows = "ABCDEFGH".split("");
  const seed = [...eventId].reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const seats = [];
  rows.forEach((row, rowIndex) => {
    for (let col = 1; col <= 10; col += 1) {
      const seatId = `${row}${col}`;
      if ((seed + rowIndex * 11 + col * 7) % 9 === 0) seats.push(seatId);
    }
  });
  return seats;
}

async function seedDatabase() {
  const count = await Event.countDocuments();
  if (count === 0) await Event.insertMany(seedEvents);
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    mongodb: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

app.get("/api/events", async (_req, res) => {
  const events = await Event.find().sort({ createdAt: -1 });
  res.json(events.map(toClientEvent));
});

app.get("/api/events/:id", async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ error: "Event not found." });
  res.json(toClientEvent(event));
});

app.post("/api/events", async (req, res) => {
  const event = await Event.create({
    title: req.body.title,
    category: req.body.category,
    date: req.body.date,
    time: req.body.time,
    location: req.body.location,
    venue: req.body.venue,
    price: Number(req.body.price),
    popularity: Number(req.body.popularity || 72),
    image: req.body.image,
    description: req.body.description
  });
  res.status(201).json(toClientEvent(event));
});

app.delete("/api/events/:id", async (req, res) => {
  await Event.findByIdAndDelete(req.params.id);
  await Booking.deleteMany({ eventId: req.params.id });
  res.json({ ok: true });
});

app.get("/api/events/:id/booked-seats", async (req, res) => {
  const bookings = await Booking.find({ eventId: req.params.id }).select("seats");
  const seats = [
    ...new Set([
      ...seededBookedSeats(req.params.id),
      ...bookings.flatMap((booking) => booking.seats)
    ])
  ];
  res.json({ seats });
});

app.post("/api/bookings", async (req, res) => {
  const { eventId, seats, customer } = req.body;
  const event = await Event.findById(eventId);

  if (!event) return res.status(404).json({ error: "Event not found." });
  if (!Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: "Please select at least one seat." });
  }

  const existing = await Booking.find({ eventId }).select("seats");
  const taken = new Set(seededBookedSeats(eventId));
  existing.forEach((booking) => booking.seats.forEach((seat) => taken.add(seat)));
  const conflict = seats.find((seat) => taken.has(seat));
  if (conflict) {
    return res.status(409).json({ error: `Seat ${conflict} is already booked.` });
  }

  const booking = await Booking.create({
    eventId: event._id,
    eventTitle: event.title,
    date: event.date,
    time: event.time,
    venue: event.venue,
    location: event.location,
    pricePerSeat: event.price,
    seats,
    total: event.price * seats.length,
    customer: {
      name: customer?.name,
      email: customer?.email,
      phone: customer?.phone
    }
  });

  res.status(201).json({
    id: booking._id.toString(),
    bookingId: `PP-${booking._id.toString().slice(-8).toUpperCase()}`,
    eventId: booking.eventId.toString(),
    eventTitle: booking.eventTitle,
    date: booking.date,
    time: booking.time,
    venue: booking.venue,
    location: booking.location,
    pricePerSeat: booking.pricePerSeat,
    seats: booking.seats,
    total: booking.total,
    customer: booking.customer,
    bookedAt: booking.createdAt
  });
});

app.get("/api/bookings/:id", async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  res.json({
    id: booking._id.toString(),
    bookingId: `PP-${booking._id.toString().slice(-8).toUpperCase()}`,
    eventId: booking.eventId.toString(),
    eventTitle: booking.eventTitle,
    date: booking.date,
    time: booking.time,
    venue: booking.venue,
    location: booking.location,
    pricePerSeat: booking.pricePerSeat,
    seats: booking.seats,
    total: booking.total,
    customer: booking.customer,
    bookedAt: booking.createdAt
  });
});

async function start() {
  if (!mongoUri) throw new Error("Missing MONGODB_URI in .env");
  await mongoose.connect(mongoUri);
  await seedDatabase();
  app.listen(port, () => {
    console.log(`API server running on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
