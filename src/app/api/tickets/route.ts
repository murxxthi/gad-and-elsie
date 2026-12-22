import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const tickets = await prisma.ticket.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            date: true,
            venue: true,
            category: true,
          },
        },
        ticketType: { select: { id: true, name: true, price: true } },
        order: {
          select: {
            id: true,
            mpesaReceiptNumber: true,
            totalAmount: true,
            emailSent: true,
            emailPreview: true,
            createdAt: true,
          },
        },
      },
    });

    const ticketsWithQr = await Promise.all(
      tickets.map(async (t) => ({
        ...t,
        qrDataUrl: await QRCode.toDataURL(t.code, {
          width: 240,
          margin: 2,
          color: { dark: "#0f172a", light: "#ffffff" },
        }),
      }))
    );

    return NextResponse.json({ tickets: ticketsWithQr });
  } catch (err) {
    console.error("GET /api/tickets error:", err);
    return NextResponse.json({ error: "Failed to load tickets" }, { status: 500 });
  }
}
