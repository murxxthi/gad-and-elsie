import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { eventInputSchema } from "@/lib/validators";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const now = new Date();
    const user = await getSessionUser();

    const ev = await prisma.event.findUnique({
      where: { id },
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

    if (!ev) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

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

    const isOwner = user?.id === ev.organiserId;
    let ownerStats = null;

    if (isOwner) {
      const [paidOrders, checkedInCount] = await Promise.all([
        prisma.order.findMany({
          where: { eventId: ev.id, status: "PAID" },
          select: { totalAmount: true },
        }),
        prisma.ticket.count({
          where: { eventId: ev.id, checkedIn: true },
        }),
      ]);
      const revenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
      const totalCapacity = ticketTypes.reduce((s, t) => s + t.capacity, 0);
      const ticketsSold = ticketTypes.reduce((s, t) => s + t.soldCount, 0);

      ownerStats = {
        ticketsSold,
        totalCapacity,
        remainingCapacity: Math.max(0, totalCapacity - ticketsSold),
        revenue,
        checkIns: checkedInCount,
      };
    }

    return NextResponse.json({
      event: {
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
        isOwner,
        ownerStats,
      },
    });
  } catch (err) {
    console.error("GET /api/events/[id] error:", err);
    return NextResponse.json({ error: "Failed to load event" }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const existing = await prisma.event.findUnique({
      where: { id },
      include: {
        ticketTypes: {
          include: { _count: { select: { tickets: true } } },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    if (user.role !== "ORGANISER" || existing.organiserId !== user.id) {
      return NextResponse.json(
        { error: "Only the event owner can edit this event" },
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

    const existingMap = new Map(existing.ticketTypes.map((tt) => [tt.id, tt]));
    const incomingIds = new Set(
      ticketTypes.map((tt) => tt.id).filter((v): v is string => Boolean(v))
    );

    for (const oldTt of existing.ticketTypes) {
      if (!incomingIds.has(oldTt.id) && oldTt._count.tickets > 0) {
        return NextResponse.json(
          {
            error: `Cannot remove "${oldTt.name}" because ${oldTt._count.tickets} ticket(s) have already been sold`,
          },
          { status: 409 }
        );
      }
    }

    for (const tt of ticketTypes) {
      if (tt.id) {
        const oldTt = existingMap.get(tt.id);
        if (!oldTt) {
          return NextResponse.json(
            { error: "Invalid ticket type ID for this event" },
            { status: 400 }
          );
        }
        if (tt.capacity < oldTt._count.tickets) {
          return NextResponse.json(
            {
              error: `Capacity for "${tt.name}" cannot be less than ${oldTt._count.tickets} already sold`,
            },
            { status: 409 }
          );
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const toDelete = existing.ticketTypes
        .filter((oldTt) => !incomingIds.has(oldTt.id))
        .map((t) => t.id);

      if (toDelete.length > 0) {
        await tx.ticketType.deleteMany({
          where: { id: { in: toDelete }, eventId: id },
        });
      }

      for (const tt of ticketTypes) {
        if (tt.id) {
          await tx.ticketType.update({
            where: { id: tt.id },
            data: { name: tt.name, price: tt.price, capacity: tt.capacity },
          });
        } else {
          await tx.ticketType.create({
            data: {
              eventId: id,
              name: tt.name,
              price: tt.price,
              capacity: tt.capacity,
            },
          });
        }
      }

      return tx.event.update({
        where: { id },
        data: {
          title,
          description,
          category,
          date: new Date(date),
          venue,
          imageUrl: imageUrl || null,
        },
        include: { ticketTypes: true },
      });
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    console.error("PATCH /api/events/[id] error:", err);
    return NextResponse.json({ error: "Failed to update event" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const existing = await prisma.event.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    if (user.role !== "ORGANISER" || existing.organiserId !== user.id) {
      return NextResponse.json(
        { error: "Only the event owner can delete this event" },
        { status: 403 }
      );
    }

    if (existing._count.tickets > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot delete an event with confirmed ticket sales. Edit event details instead.",
        },
        { status: 409 }
      );
    }

    await prisma.event.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/events/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete event" }, { status: 500 });
  }
}
