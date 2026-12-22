import nodemailer from "nodemailer";
import QRCode from "qrcode";

export interface TicketEmailPayload {
  orderId: string;
  attendeeName: string;
  attendeeEmail: string;
  eventTitle: string;
  eventDate: Date;
  eventVenue: string;
  ticketTypeName: string;
  totalAmount: number;
  mpesaReceiptNumber: string;
  tickets: Array<{ id: string; code: string }>;
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
}

export async function sendTicketConfirmationEmail(
  payload: TicketEmailPayload
): Promise<{ sent: boolean; preview: string }> {
  const qrAttachments = await Promise.all(
    payload.tickets.map(async (ticket) => {
      const dataUrl = await QRCode.toDataURL(ticket.code, {
        width: 240,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      const base64 = dataUrl.split(",")[1];
      return {
        code: ticket.code,
        cid: `qr-${ticket.code}@futurepass`,
        dataUrl,
        buffer: Buffer.from(base64, "base64"),
      };
    })
  );

  const formattedDate = new Intl.DateTimeFormat("en-KE", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(payload.eventDate);

  const ticketCardsHtml = qrAttachments
    .map(
      (item, idx) => `
      <div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;background:#ffffff;">
        <div style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;">
          Ticket ${idx + 1} of ${qrAttachments.length} · ${payload.ticketTypeName}
        </div>
        <div style="font-size:20px;font-weight:700;color:#0f172a;margin:6px 0;font-family:monospace;">
          ${item.code}
        </div>
        <img src="cid:${item.cid}" alt="QR Code for ${item.code}" width="160" height="160" style="display:block;margin:10px 0;border:1px solid #e2e8f0;border-radius:8px;" />
        <div style="font-size:12px;color:#475569;">Present this QR code or unique code at the entrance. Single-use only.</div>
      </div>`
    )
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:24px;border-radius:16px;">
      <h1 style="margin:0 0 8px;color:#0f172a;font-size:22px;">Your Tickets Are Confirmed!</h1>
      <p style="margin:0 0 18px;color:#475569;">Hi ${payload.attendeeName}, thank you for your M-Pesa payment (Receipt: <strong>${payload.mpesaReceiptNumber}</strong>).</p>
      <div style="background:#0f172a;color:#ffffff;padding:16px;border-radius:12px;margin-bottom:18px;">
        <div style="font-size:18px;font-weight:700;">${payload.eventTitle}</div>
        <div style="font-size:13px;color:#cbd5e1;margin-top:6px;">${formattedDate}</div>
        <div style="font-size:13px;color:#cbd5e1;margin-top:2px;">Venue: ${payload.eventVenue}</div>
        <div style="font-size:13px;color:#34d399;margin-top:8px;font-weight:600;">Total Paid: KES ${payload.totalAmount.toLocaleString()}</div>
      </div>
      ${ticketCardsHtml}
      <p style="font-size:12px;color:#64748b;margin-top:16px;">You can also access your tickets anytime under My Tickets in your FuturePass account.</p>
    </div>
  `;

  const previewSummary = JSON.stringify({
    to: payload.attendeeEmail,
    subject: `Your Tickets for ${payload.eventTitle} (${payload.mpesaReceiptNumber})`,
    sentAt: new Date().toISOString(),
    mode: isSmtpConfigured() ? "smtp" : "local-preview",
    codes: payload.tickets.map((t) => t.code),
    eventTitle: payload.eventTitle,
    mpesaReceiptNumber: payload.mpesaReceiptNumber,
  });

  if (!isSmtpConfigured()) {
    console.info(
      `[Email Local Preview] To: ${payload.attendeeEmail} | Event: ${payload.eventTitle} | Codes: ${payload.tickets.map((t) => t.code).join(", ")}`
    );
    return { sent: true, preview: previewSummary };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || "FuturePass Tickets <noreply@futurepass.local>",
    to: payload.attendeeEmail,
    subject: `Your Tickets for ${payload.eventTitle} (${payload.mpesaReceiptNumber})`,
    text: `Hi ${payload.attendeeName}, your M-Pesa payment (${payload.mpesaReceiptNumber}) is confirmed for ${payload.eventTitle} on ${formattedDate} at ${payload.eventVenue}. Ticket codes: ${payload.tickets.map((t) => t.code).join(", ")}`,
    html,
    attachments: qrAttachments.map((item) => ({
      filename: `${item.code}.png`,
      content: item.buffer,
      cid: item.cid,
    })),
  });

  return { sent: true, preview: previewSummary };
}
