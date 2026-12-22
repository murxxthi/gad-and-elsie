import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { confirmOrderAndIssueTickets } from "@/lib/tickets";

const simulateSchema = z.object({
  orderId: z.string().min(1),
  action: z.enum(["CONFIRM", "FAIL"]),
});

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = simulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid simulation request" }, { status: 400 });
    }

    const { orderId, action } = parsed.data;
    const order = await prisma.order.findUnique({ where: { id: orderId } });

    if (!order || order.userId !== user.id) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.paymentMode !== "LOCAL_SIMULATOR") {
      return NextResponse.json(
        { error: "Simulation is only available for local sandbox orders" },
        { status: 403 }
      );
    }

    if (action === "FAIL") {
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "FAILED",
          failureReason: "Payment cancelled by attendee in M-Pesa simulator",
        },
      });
      return NextResponse.json({ order: updated, tickets: [] });
    }

    const simReceipt = `SIM${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const result = await confirmOrderAndIssueTickets({
      orderId: order.id,
      mpesaReceiptNumber: simReceipt,
      paymentMode: "LOCAL_SIMULATOR",
    });

    return NextResponse.json({
      order: result.order,
      tickets: result.tickets,
    });
  } catch (err) {
    console.error("POST /api/payments/mpesa/simulate error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to process simulated payment",
      },
      { status: 400 }
    );
  }
}
