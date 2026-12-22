import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { bookingCreateSchema } from "@/lib/validators";
import {
  isDarajaConfigured,
  initiateDarajaStkPush,
  normalizeKenyanPhone,
} from "@/lib/mpesa";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please log in to book tickets" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = bookingCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid booking details" },
        { status: 400 }
      );
    }

    const { eventId, ticketTypeId, quantity, phoneNumber } = parsed.data;
    const normalizedPhone = normalizeKenyanPhone(phoneNumber);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          error:
            "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678)",
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const useDaraja = isDarajaConfigured();

    const reservation = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new Error("NOT_FOUND:Event not found");
      }
      if (event.date.getTime() < now.getTime()) {
        throw new Error("BAD_REQUEST:This event has already taken place");
      }

      const ticketType = await tx.ticketType.findUnique({
        where: { id: ticketTypeId },
      });
      if (!ticketType || ticketType.eventId !== eventId) {
        throw new Error("NOT_FOUND:Ticket type not found for this event");
      }

      // Acquire SQLite write lock early in the transaction to serialize concurrent bookings
      await tx.ticketType.update({
        where: { id: ticketType.id },
        data: { name: ticketType.name },
      });

      const [soldCount, pendingAgg] = await Promise.all([
        tx.ticket.count({ where: { ticketTypeId } }),
        tx.order.aggregate({
          where: {
            ticketTypeId,
            status: "PENDING",
            expiresAt: { gt: now },
          },
          _sum: { quantity: true },
        }),
      ]);

      const activePending = pendingAgg._sum.quantity ?? 0;
      const available = ticketType.capacity - soldCount - activePending;

      if (quantity > available) {
        throw new Error(
          available <= 0
            ? "CONFLICT:This ticket type is sold out or currently reserved"
            : `CONFLICT:Only ${available} ticket(s) remaining for ${ticketType.name}`
        );
      }

      const totalAmount = ticketType.price * quantity;
      const order = await tx.order.create({
        data: {
          userId: user.id,
          eventId,
          ticketTypeId,
          quantity,
          totalAmount,
          phoneNumber: normalizedPhone,
          status: "PENDING",
          paymentMode: useDaraja ? "DARAJA_SANDBOX" : "LOCAL_SIMULATOR",
          expiresAt,
        },
      });

      return { order, event, ticketType };
    });

    if (useDaraja) {
      try {
        const stkRes = await initiateDarajaStkPush({
          phoneNumber: normalizedPhone,
          amount: reservation.order.totalAmount,
          accountReference: `FP-${reservation.order.id.slice(-6).toUpperCase()}`,
          transactionDesc: reservation.event.title,
        });

        const updatedOrder = await prisma.order.update({
          where: { id: reservation.order.id },
          data: {
            checkoutRequestId: stkRes.CheckoutRequestID,
            merchantRequestId: stkRes.MerchantRequestID,
          },
        });

        return NextResponse.json(
          {
            order: updatedOrder,
            mode: "DARAJA_SANDBOX",
            customerMessage:
              stkRes.CustomerMessage ||
              "STK Push sent. Enter your M-Pesa PIN on your phone.",
          },
          { status: 201 }
        );
      } catch (darajaErr) {
        await prisma.order.update({
          where: { id: reservation.order.id },
          data: {
            status: "FAILED",
            failureReason:
              darajaErr instanceof Error
                ? darajaErr.message
                : "Daraja STK Push request failed",
          },
        });
        return NextResponse.json(
          {
            error:
              darajaErr instanceof Error
                ? darajaErr.message
                : "Failed to initiate M-Pesa STK Push",
          },
          { status: 502 }
        );
      }
    }

    // Local Sandbox Simulator mode
    const simCheckoutId = `SIM-CHK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const simMerchantId = `SIM-MRC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const updatedOrder = await prisma.order.update({
      where: { id: reservation.order.id },
      data: {
        checkoutRequestId: simCheckoutId,
        merchantRequestId: simMerchantId,
      },
    });

    return NextResponse.json(
      {
        order: updatedOrder,
        mode: "LOCAL_SIMULATOR",
        customerMessage:
          "Sandbox STK Push simulated. Complete payment in the M-Pesa prompt below.",
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
    }
    if (msg.startsWith("CONFLICT:")) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    console.error("POST /api/payments/mpesa/stkpush error:", err);
    return NextResponse.json(
      { error: "Failed to initiate booking" },
      { status: 500 }
    );
  }
}
