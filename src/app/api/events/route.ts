import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { eventInputSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";
    const dateFilter = searchParams.get("date") || "";
    const includePast = searchParams.get("includePast") === "true";

    const now = new Date();
    const where: Record<string, unknown> = {};

    if (!includePast) {
      where.date = { gte: now };
    }

    if (dateFilter === "today") {
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      where.date = { gte: now, lte: endOfDay };
    } else if (dateFilter === "week") {
      const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      where.date = { gte: now, lte: nextWeek };
    } else if (dateFilter === "month") {
      const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      where.date = { gte: now, lte: nextMonth };
    }

    if (category && category !== "All") {
      where.category = category;
    }

    if (q) {
      where.OR = [
        { title: { contains: q } },
        { description: { contains: q } },
        { venue: { contains: q } },
        { category: { contains: q } },
      ];
    }

    const events = await prisma.event.findMany({
      where,
      orderBy: { date: "asc" },
      include: {
        organiser: { select: { id: true, name: true } },
        ticketTypes: {
          orderBy: { price: "asc" },
          include: {
            _count: { select: { tickets: true } },
            orders: {
              where: { status: "PENDING", expiresAt: { gt: now } },
              select: { quantity: true },
            },
          },
        },
      },
    });

    const formatted = events.map((ev) => {
      const ticketTypes = ev.ticketTypes.map((tt) => {
        const soldCount = tt._count.tickets;
        const activePending = tt.orders.reduce((sum, o) => sum + o.quantity, 0);
        const remaining = Math.max(0, tt.capacity - soldCount - activePending);
        return {
          id: tt.id,
          name: tt.name,
          price: tt.price,
          capacity: tt.capacity,
          soldCount,
          activePending,
          remaining,
        };
      });

      const totalCapacity = ticketTypes.reduce((sum, t) => sum + t.capacity, 0);
      const totalSold = ticketTypes.reduce((sum, t) => sum + t.soldCount, 0);
      const totalRemaining = ticketTypes.reduce((sum, t) => sum + t.remaining, 0);
      const minPrice = ticketTypes.length
        ? Math.min(...ticketTypes.map((t) => t.price))
        : 0;

      return {
        id: ev.id,
        title: ev.title,
        description: ev.description,
        category: ev.category,
        date: ev.date,
        venue: ev.venue,
        imageUrl: ev.imageUrl,
        organiserId: ev.organiserId,
        organiser: ev.organiser,
        ticketTypes,
        totalCapacity,
        totalSold,
        totalRemaining,
        minPrice,
      };
    });

    return NextResponse.json({ events: formatted });
  } catch (err) {
    console.error("GET /api/events error:", err);
    return NextResponse.json({ error: "Failed to load events" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (user.role !== "ORGANISER") {
      return NextResponse.json(
        { error: "Only organiser accounts can create events" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = eventInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid event data" },
        { status: 400 }
      );
    }

    const { title, description, category, date, venue, imageUrl, ticketTypes } =
      parsed.data;

    const parsedDate = new Date(date);
    if (parsedDate.getTime() < Date.now() - 60_000) {
      return NextResponse.json(
        { error: "Event date must be in the future" },
        { status: 400 }
      );
    }

    const event = await prisma.event.create({
      data: {
        organiserId: user.id,
        title,
        description,
        category,
        date: parsedDate,
        venue,
        imageUrl: imageUrl || null,
        ticketTypes: {
          create: ticketTypes.map((tt) => ({
            name: tt.name,
            price: tt.price,
            capacity: tt.capacity,
          })),
        },
      },
      include: {
        ticketTypes: true,
      },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    console.error("POST /api/events error:", err);
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
  }
}
