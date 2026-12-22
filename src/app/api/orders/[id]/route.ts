import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { queryDarajaStkStatus } from "@/lib/mpesa";
import { confirmOrderAndIssueTickets } from "@/lib/tickets";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const pollDaraja = searchParams.get("pollDaraja") === "true";

    let order = await prisma.order.findUnique({
      where: { id },
      include: {
        event: { select: { id: true, title: true, date: true, venue: true } },
        ticketType: { select: { id: true, name: true, price: true } },
        tickets: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!order || order.userId !== user.id) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (
      pollDaraja &&
      order.status === "PENDING" &&
      order.paymentMode === "DARAJA_SANDBOX" &&
      order.checkoutRequestId
    ) {
      try {
        const statusRes = await queryDarajaStkStatus(order.checkoutRequestId);
        if (String(statusRes.ResultCode) === "0") {
          await confirmOrderAndIssueTickets({
            orderId: order.id,
            mpesaReceiptNumber: `DARAJA-${order.checkoutRequestId.slice(-8)}`,
            paymentMode: "DARAJA_SANDBOX",
          });
          order = (await prisma.order.findUnique({
            where: { id },
            include: {
              event: { select: { id: true, title: true, date: true, venue: true } },
              ticketType: { select: { id: true, name: true, price: true } },
              tickets: { orderBy: { createdAt: "asc" } },
            },
          }))!;
        } else if (
          statusRes.ResultCode !== undefined &&
          String(statusRes.ResultCode) !== ""
        ) {
          order = await prisma.order.update({
            where: { id: order.id },
            data: {
              status: "FAILED",
              failureReason: statusRes.ResultDesc || "M-Pesa payment failed",
            },
            include: {
              event: { select: { id: true, title: true, date: true, venue: true } },
              ticketType: { select: { id: true, name: true, price: true } },
              tickets: { orderBy: { createdAt: "asc" } },
            },
          });
        }
      } catch {
        // Ignore transient query errors while user enters PIN
      }
    }

    return NextResponse.json({ order });
  } catch (err) {
    console.error("GET /api/orders/[id] error:", err);
    return NextResponse.json({ error: "Failed to load order" }, { status: 500 });
  }
}
