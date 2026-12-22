import crypto from "node:crypto";
import { prisma } from "./prisma";
import { sendTicketConfirmationEmail } from "./email";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateTicketCode(): string {
  const randomPart = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = "";
    for (let i = 0; i < len; i++) {
      out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return out;
  };
  return `FLA-${randomPart(4)}-${randomPart(4)}`;
}

export async function getTicketTypeAvailability(ticketTypeId: string) {
  const ticketType = await prisma.ticketType.findUnique({
    where: { id: ticketTypeId },
  });
  if (!ticketType) return null;

  const now = new Date();
  const [soldCount, pendingAgg] = await Promise.all([
    prisma.ticket.count({
      where: { ticketTypeId },
    }),
    prisma.order.aggregate({
      where: {
        ticketTypeId,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      _sum: { quantity: true },
    }),
  ]);

  const activePending = pendingAgg._sum.quantity ?? 0;
  const remainingForBooking = Math.max(0, ticketType.capacity - soldCount - activePending);
  const remainingConfirmed = Math.max(0, ticketType.capacity - soldCount);

  return {
    capacity: ticketType.capacity,
    soldCount,
    activePending,
    remainingForBooking,
    remainingConfirmed,
  };
}

export async function confirmOrderAndIssueTickets(params: {
  orderId: string;
  mpesaReceiptNumber: string;
  paymentMode?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: {
        user: true,
        event: true,
        ticketType: true,
        tickets: true,
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    if (order.status === "PAID") {
      return { order, tickets: order.tickets, alreadyPaid: true };
    }

    if (order.status === "FAILED" || order.status === "CANCELLED") {
      throw new Error(`Order is ${order.status.toLowerCase()} and cannot be confirmed`);
    }

    // Strict capacity guard right before issuing tickets
    const soldCount = await tx.ticket.count({
      where: { ticketTypeId: order.ticketTypeId },
    });

    if (soldCount + order.quantity > order.ticketType.capacity) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "FAILED",
          failureReason: "Ticket capacity exceeded before payment confirmation",
        },
      });
      throw new Error("Insufficient ticket capacity remaining");
    }

    const createdTickets = [];
    for (let i = 0; i < order.quantity; i++) {
      let code = generateTicketCode();
      // Retry if rare collision occurs
      while (await tx.ticket.findUnique({ where: { code } })) {
        code = generateTicketCode();
      }
      const ticket = await tx.ticket.create({
        data: {
          orderId: order.id,
          eventId: order.eventId,
          ticketTypeId: order.ticketTypeId,
          userId: order.userId,
          code,
        },
      });
      createdTickets.push(ticket);
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: "PAID",
        mpesaReceiptNumber: params.mpesaReceiptNumber,
        paymentMode: params.paymentMode ?? order.paymentMode,
      },
      include: {
        user: true,
        event: true,
        ticketType: true,
      },
    });

    return { order: updatedOrder, tickets: createdTickets, alreadyPaid: false };
  });

  if (!result.alreadyPaid) {
    try {
      const emailRes = await sendTicketConfirmationEmail({
        orderId: result.order.id,
        attendeeName: result.order.user.name,
        attendeeEmail: result.order.user.email,
        eventTitle: result.order.event.title,
        eventDate: result.order.event.date,
        eventVenue: result.order.event.venue,
        ticketTypeName: result.order.ticketType.name,
        totalAmount: result.order.totalAmount,
        mpesaReceiptNumber: result.order.mpesaReceiptNumber || params.mpesaReceiptNumber,
        tickets: result.tickets.map((t) => ({ id: t.id, code: t.code })),
      });

      await prisma.order.update({
        where: { id: result.order.id },
        data: {
          emailSent: emailRes.sent,
          emailPreview: emailRes.preview,
        },
      });
    } catch (err) {
      console.error("Failed to send ticket confirmation email:", err);
    }
  }

  return result;
}
