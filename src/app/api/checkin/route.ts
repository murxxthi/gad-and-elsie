import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { checkInSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (user.role !== "ORGANISER") {
      return NextResponse.json(
        { error: "Only event organisers can verify tickets" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = checkInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid ticket code" },
        { status: 400 }
      );
    }

    const normalizedCode = parsed.data.code.trim().toUpperCase();
    const targetEventId = parsed.data.eventId;

    const ticket = await prisma.ticket.findUnique({
      where: { code: normalizedCode },
      include: {
        event: { select: { id: true, title: true, date: true, venue: true, organiserId: true } },
        ticketType: { select: { name: true, price: true } },
        user: { select: { name: true, email: true } },
      },
    });

    if (!ticket) {
      return NextResponse.json(
        {
          valid: false,
          status: "INVALID",
          error: `No ticket found with code "${normalizedCode}"`,
        },
        { status: 404 }
      );
    }

    if (ticket.event.organiserId !== user.id) {
      return NextResponse.json(
        {
          valid: false,
          status: "UNAUTHORIZED",
          error: "You can only check in tickets for events you own",
        },
        { status: 403 }
      );
    }

    if (targetEventId && ticket.eventId !== targetEventId) {
      return NextResponse.json(
        {
          valid: false,
          status: "WRONG_EVENT",
          error: `This ticket belongs to "${ticket.event.title}", not the selected event`,
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const claim = await prisma.ticket.updateMany({
      where: { id: ticket.id, checkedIn: false },
      data: {
        checkedIn: true,
        checkedInAt: now,
        checkedInById: user.id,
      },
    });

    if (claim.count === 0) {
      return NextResponse.json(
        {
          valid: false,
          status: "ALREADY_USED",
          error: "Ticket has already been used for entry",
          ticket: {
            code: ticket.code,
            attendeeName: ticket.user.name,
            attendeeEmail: ticket.user.email,
            ticketType: ticket.ticketType.name,
            eventTitle: ticket.event.title,
            checkedInAt: ticket.checkedInAt,
          },
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      valid: true,
      status: "CHECKED_IN",
      message: "Ticket verified! Attendee checked in.",
      ticket: {
        code: ticket.code,
        attendeeName: ticket.user.name,
        attendeeEmail: ticket.user.email,
        ticketType: ticket.ticketType.name,
        eventTitle: ticket.event.title,
        checkedInAt: now,
      },
    });
  } catch (err) {
    console.error("POST /api/checkin error:", err);
    return NextResponse.json(
      { error: "Failed to verify ticket" },
      { status: 500 }
    );
  }
}
