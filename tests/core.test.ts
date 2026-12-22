import test from "node:test";
import assert from "node:assert/strict";
import { normalizeKenyanPhone } from "../src/lib/mpesa";
import { generateTicketCode, confirmOrderAndIssueTickets } from "../src/lib/tickets";
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
} from "../src/lib/auth";
import { eventInputSchema, bookingCreateSchema } from "../src/lib/validators";
import { prisma } from "../src/lib/prisma";

test("normalizeKenyanPhone formats Kenyan numbers to 2547/2541 MSISDN", () => {
  assert.equal(normalizeKenyanPhone("0712345678"), "254712345678");
  assert.equal(normalizeKenyanPhone("+254 712 345 678"), "254712345678");
  assert.equal(normalizeKenyanPhone("0110987654"), "254110987654");
  assert.equal(normalizeKenyanPhone("712345678"), "254712345678");
  assert.equal(normalizeKenyanPhone("12345"), null);
});

test("generateTicketCode produces unique FLA-XXXX-XXXX codes", () => {
  const codes = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const code = generateTicketCode();
    assert.match(code, /^FLA-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    codes.add(code);
  }
  assert.equal(codes.size, 50);
});

test("password hashing and JWT session roundtrip work", async () => {
  const hash = await hashPassword("SecretPass123!");
  assert.equal(await verifyPassword("SecretPass123!", hash), true);
  assert.equal(await verifyPassword("WrongPass", hash), false);

  const token = await signSessionToken({ userId: "user_123", role: "ORGANISER" });
  const payload = await verifySessionToken(token);
  assert.deepEqual(payload, { userId: "user_123", role: "ORGANISER" });
});

test("validators reject invalid event and booking payloads", () => {
  const badEvent = eventInputSchema.safeParse({
    title: "Hi",
    description: "Short",
    date: "not-a-date",
    venue: "A",
    ticketTypes: [],
  });
  assert.equal(badEvent.success, false);

  const badBooking = bookingCreateSchema.safeParse({
    eventId: "ev1",
    ticketTypeId: "tt1",
    quantity: 25,
    phoneNumber: "0712345678",
  });
  assert.equal(badBooking.success, false);
});

test("capacity enforcement and single-use check-in hold in SQLite", async () => {
  const organiser = await prisma.user.findUnique({
    where: { email: "organiser@futurelabs.africa" },
  });
  const attendee = await prisma.user.findUnique({
    where: { email: "attendee@futurelabs.africa" },
  });

  assert.ok(organiser, "Seeded organiser must exist");
  assert.ok(attendee, "Seeded attendee must exist");

  const tempEvent = await prisma.event.create({
    data: {
      organiserId: organiser.id,
      title: "Test Capacity Event",
      description: "Automated test event for strict capacity verification.",
      category: "Tech",
      date: new Date(Date.now() + 86_400_000),
      venue: "Test Hall",
      ticketTypes: {
        create: [{ name: "Limited", price: 500, capacity: 2 }],
      },
    },
    include: { ticketTypes: true },
  });

  const tt = tempEvent.ticketTypes[0];

  try {
    const order1 = await prisma.order.create({
      data: {
        userId: attendee.id,
        eventId: tempEvent.id,
        ticketTypeId: tt.id,
        quantity: 2,
        totalAmount: 1000,
        phoneNumber: "254723456789",
        status: "PENDING",
        paymentMode: "LOCAL_SIMULATOR",
        expiresAt: new Date(Date.now() + 300_000),
      },
    });

    const confirmed = await confirmOrderAndIssueTickets({
      orderId: order1.id,
      mpesaReceiptNumber: "TESTRCPT1",
      paymentMode: "LOCAL_SIMULATOR",
    });
    assert.equal(confirmed.tickets.length, 2);

    // Oversell attempt should fail inside confirmOrderAndIssueTickets
    const order2 = await prisma.order.create({
      data: {
        userId: attendee.id,
        eventId: tempEvent.id,
        ticketTypeId: tt.id,
        quantity: 1,
        totalAmount: 500,
        phoneNumber: "254723456789",
        status: "PENDING",
        paymentMode: "LOCAL_SIMULATOR",
        expiresAt: new Date(Date.now() + 300_000),
      },
    });

    await assert.rejects(
      () =>
        confirmOrderAndIssueTickets({
          orderId: order2.id,
          mpesaReceiptNumber: "TESTRCPT2",
          paymentMode: "LOCAL_SIMULATOR",
        }),
      /Insufficient ticket capacity/
    );

    // Single-use check-in claim
    const ticket = confirmed.tickets[0];
    const firstScan = await prisma.ticket.updateMany({
      where: { id: ticket.id, checkedIn: false },
      data: { checkedIn: true, checkedInAt: new Date(), checkedInById: organiser.id },
    });
    assert.equal(firstScan.count, 1);

    const secondScan = await prisma.ticket.updateMany({
      where: { id: ticket.id, checkedIn: false },
      data: { checkedIn: true, checkedInAt: new Date(), checkedInById: organiser.id },
    });
    assert.equal(secondScan.count, 0);
  } finally {
    await prisma.event.delete({ where: { id: tempEvent.id } });
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
