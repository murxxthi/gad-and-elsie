import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (user.role !== "ORGANISER") {
      return NextResponse.json(
        { error: "Only organiser accounts can access the dashboard" },
        { status: 403 }
      );
    }

    const events = await prisma.event.findMany({
      where: { organiserId: user.id },
      orderBy: { date: "asc" },
      include: {
        ticketTypes: {
          orderBy: { price: "asc" },
          include: {
            _count: { select: { tickets: true } },
          },
        },
        orders: {
          where: { status: "PAID" },
          select: { totalAmount: true },
        },
        tickets: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            code: true,
            checkedIn: true,
            checkedInAt: true,
            createdAt: true,
            ticketType: { select: { name: true, price: true } },
            user: { select: { name: true, email: true } },
          },
        },
      },
    });

    const summary = events.map((ev) => {
      const totalCapacity = ev.ticketTypes.reduce((s, tt) => s + tt.capacity, 0);
      const ticketsSold = ev.tickets.length;
      const remainingCapacity = Math.max(0, totalCapacity - ticketsSold);
      const revenue = ev.orders.reduce((s, o) => s + o.totalAmount, 0);
      const checkIns = ev.tickets.filter((t) => t.checkedIn).length;

      return {
        id: ev.id,
        title: ev.title,
        description: ev.description,
        category: ev.category,
        date: ev.date,
        venue: ev.venue,
        imageUrl: ev.imageUrl,
        ticketsSold,
        totalCapacity,
        remainingCapacity,
        revenue,
        checkIns,
        ticketTypes: ev.ticketTypes.map((tt) => ({
          id: tt.id,
          name: tt.name,
          price: tt.price,
          capacity: tt.capacity,
          soldCount: tt._count.tickets,
          remaining: Math.max(0, tt.capacity - tt._count.tickets),
        })),
        recentTickets: ev.tickets.slice(0, 15).map((t) => ({
          id: t.id,
          code: t.code,
          checkedIn: t.checkedIn,
          checkedInAt: t.checkedInAt,
          createdAt: t.createdAt,
          ticketTypeName: t.ticketType.name,
          attendeeName: t.user.name,
          attendeeEmail: t.user.email,
        })),
      };
    });

    const totals = summary.reduce(
      (acc, ev) => ({
        eventsCount: acc.eventsCount + 1,
        ticketsSold: acc.ticketsSold + ev.ticketsSold,
        totalCapacity: acc.totalCapacity + ev.totalCapacity,
        remainingCapacity: acc.remainingCapacity + ev.remainingCapacity,
        revenue: acc.revenue + ev.revenue,
        checkIns: acc.checkIns + ev.checkIns,
      }),
      {
        eventsCount: 0,
        ticketsSold: 0,
        totalCapacity: 0,
        remainingCapacity: 0,
        revenue: 0,
        checkIns: 0,
      }
    );

    return NextResponse.json({ totals, events: summary });
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json(
      { error: "Failed to load organiser dashboard" },
      { status: 500 }
    );
  }
}
