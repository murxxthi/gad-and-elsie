import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const organiserPassword = await bcrypt.hash("Organiser123!", 10);
  const attendeePassword = await bcrypt.hash("Attendee123!", 10);

  const organiser = await prisma.user.upsert({
    where: { email: "organiser@futurelabs.africa" },
    update: {},
    create: {
      name: "Amara Okafor",
      email: "organiser@futurelabs.africa",
      passwordHash: organiserPassword,
      role: Role.ORGANISER,
      phone: "254712345678",
    },
  });

  const attendee = await prisma.user.upsert({
    where: { email: "attendee@futurelabs.africa" },
    update: {},
    create: {
      name: "Brian Kamau",
      email: "attendee@futurelabs.africa",
      passwordHash: attendeePassword,
      role: Role.ATTENDEE,
      phone: "254723456789",
    },
  });

  const existingEvents = await prisma.event.count();
  if (existingEvents === 0) {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    const techEvent = await prisma.event.create({
      data: {
        organiserId: organiser.id,
        title: "Nairobi Tech & AI Summit 2027",
        description:
          "Join developers, founders, and product builders across East Africa for hands-on workshops on AI engineering, fintech integrations, and scalable web architectures.",
        category: "Tech",
        date: new Date(now + 10 * day),
        venue: "Sarit Expo Centre, Westlands, Nairobi",
        ticketTypes: {
          create: [
            { name: "Regular Pass", price: 1500, capacity: 120 },
            { name: "VIP All-Access", price: 4000, capacity: 30 },
          ],
        },
      },
      include: { ticketTypes: true },
    });

    const musicEvent = await prisma.event.create({
      data: {
        organiserId: organiser.id,
        title: "Afrobeats & Sunset Sessions",
        description:
          "An open-air evening of live percussion, DJ sets, street food pop-ups, and good energy under the Nairobi skyline.",
        category: "Music",
        date: new Date(now + 4 * day),
        venue: "The Alchemist, Westlands, Nairobi",
        ticketTypes: {
          create: [
            { name: "Early Bird", price: 800, capacity: 80 },
            { name: "Standard Gate", price: 1500, capacity: 100 },
          ],
        },
      },
      include: { ticketTypes: true },
    });

    await prisma.event.create({
      data: {
        organiserId: organiser.id,
        title: "East Africa Founders Mixer",
        description:
          "Evening networking and lightning pitches connecting early-stage startup teams, angel investors, and ecosystem mentors.",
        category: "Business",
        date: new Date(now + 18 * day),
        venue: "iHub Nairobi, Senteu Plaza, Kilimani",
        ticketTypes: {
          create: [
            { name: "General Admission", price: 1000, capacity: 60 },
            { name: "Founder Pitch Slot", price: 3500, capacity: 15 },
          ],
        },
      },
    });

    await prisma.event.create({
      data: {
        organiserId: organiser.id,
        title: "Karura Forest Trail Run",
        description:
          "Scenic 10KM and 21KM forest trail run with hydration stations, chip timing, and post-race wellness recovery lounge.",
        category: "Sports",
        date: new Date(now + 25 * day),
        venue: "Karura Forest Gate A, Limuru Road",
        ticketTypes: {
          create: [
            { name: "10KM Trail Run", price: 1200, capacity: 150 },
            { name: "21KM Half Marathon", price: 2000, capacity: 80 },
          ],
        },
      },
    });

    const techRegular = techEvent.ticketTypes[0];
    const musicEarly = musicEvent.ticketTypes[0];

    const order1 = await prisma.order.create({
      data: {
        userId: attendee.id,
        eventId: techEvent.id,
        ticketTypeId: techRegular.id,
        quantity: 2,
        totalAmount: techRegular.price * 2,
        phoneNumber: "254723456789",
        status: "PAID",
        paymentMode: "LOCAL_SIMULATOR",
        checkoutRequestId: "SEED-CHK-001",
        mpesaReceiptNumber: "SIM9X4K2AB",
        emailSent: true,
        expiresAt: new Date(now + day),
      },
    });

    await prisma.ticket.createMany({
      data: [
        {
          orderId: order1.id,
          eventId: techEvent.id,
          ticketTypeId: techRegular.id,
          userId: attendee.id,
          code: "FLA-TECH-2027",
          checkedIn: false,
        },
        {
          orderId: order1.id,
          eventId: techEvent.id,
          ticketTypeId: techRegular.id,
          userId: attendee.id,
          code: "FLA-TECH-9981",
          checkedIn: true,
          checkedInAt: new Date(),
          checkedInById: organiser.id,
        },
      ],
    });

    const order2 = await prisma.order.create({
      data: {
        userId: attendee.id,
        eventId: musicEvent.id,
        ticketTypeId: musicEarly.id,
        quantity: 1,
        totalAmount: musicEarly.price,
        phoneNumber: "254723456789",
        status: "PAID",
        paymentMode: "LOCAL_SIMULATOR",
        checkoutRequestId: "SEED-CHK-002",
        mpesaReceiptNumber: "SIM7M2P8QW",
        emailSent: true,
        expiresAt: new Date(now + day),
      },
    });

    await prisma.ticket.create({
      data: {
        orderId: order2.id,
        eventId: musicEvent.id,
        ticketTypeId: musicEarly.id,
        userId: attendee.id,
        code: "FLA-AFRO-4410",
        checkedIn: false,
      },
    });
  }

  console.log("Seed completed:");
  console.log("  Organiser: organiser@futurelabs.africa / Organiser123!");
  console.log("  Attendee:  attendee@futurelabs.africa / Attendee123!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
