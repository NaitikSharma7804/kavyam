import { Resend } from "resend";
import nodemailer from "nodemailer";
import type { BookingRecord, EventRecord } from "@/types";
import { generateTicketPdf } from "@/lib/pdf/ticket";
import { formatEventDate, formatEventTime, formatINR } from "@/lib/utils";

export async function sendBookingConfirmationEmail(params: {
  booking: BookingRecord;
  event: EventRecord;
}): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const { booking, event } = params;

  const pdfBytes = await generateTicketPdf({ booking, event });
  const pdfBuffer = Buffer.from(pdfBytes);
  const filename = `Funkaar-Ticket-${booking.booking_code}.pdf`;
  const subject = `Your Tickets for ${event.title} (${booking.booking_code})`;

  const html = `
    <div style="background:#07070a;color:#f4f4f6;font-family:Inter,Arial,sans-serif;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#111118;border:1px solid #2b2720;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(90deg,#c8973a,#e6b85c);padding:18px 24px;color:#07070a;">
          <div style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">Funkaar • Official Ticket</div>
          <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">${event.title}</h1>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px;color:#d4d4d8;font-size:14px;">
            Hi <strong>${booking.attendee_name}</strong>, your seats at <strong>${event.venue}</strong> are confirmed! Your official PDF ticket with entry QR code is attached to this email.
          </p>
          <div style="background:#0a0a0f;border:1px solid #24242f;border-radius:12px;padding:16px;margin-bottom:20px;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;color:#e4e4e7;">
              <tr><td style="padding:6px 0;color:#9ca3af;">Booking ID</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#e6b85c;">${booking.booking_code}</td></tr>
              <tr><td style="padding:6px 0;color:#9ca3af;">Date & Time</td><td style="padding:6px 0;text-align:right;">${formatEventDate(event.event_date)} • ${formatEventTime(event.event_date)}</td></tr>
              <tr><td style="padding:6px 0;color:#9ca3af;">Venue</td><td style="padding:6px 0;text-align:right;">${event.venue}</td></tr>
              <tr><td style="padding:6px 0;color:#9ca3af;">Seats</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#e6b85c;">${booking.seat_labels.join(", ")}</td></tr>
              <tr><td style="padding:6px 0;color:#9ca3af;">Total Paid</td><td style="padding:6px 0;text-align:right;font-weight:700;">${formatINR(booking.total_amount)}</td></tr>
            </table>
          </div>
          <p style="margin:0;color:#9ca3af;font-size:12px;">
            Please arrive at least 30 minutes prior (${event.doors_open_label || "5:45 PM IST"}) with your PDF QR pass and college/photo ID.
          </p>
        </div>
      </div>
    </div>
  `;

  // 1. Primary: Resend
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const from =
        process.env.EMAIL_FROM || "Funkaar Events <tickets@resend.dev>";

      await resend.emails.send({
        from,
        to: booking.attendee_email,
        subject,
        html,
        attachments: [
          {
            filename,
            content: pdfBuffer,
          },
        ],
      });

      return { sent: true, provider: "resend" };
    } catch (err) {
      console.error("Resend email error:", err);
      return {
        sent: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Failed via Resend",
      };
    }
  }

  // 2. Fallback: Nodemailer SMTP
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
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
        from: process.env.EMAIL_FROM || process.env.SMTP_USER,
        to: booking.attendee_email,
        subject,
        html,
        attachments: [
          {
            filename,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ],
      });

      return { sent: true, provider: "smtp" };
    } catch (err) {
      console.error("SMTP email error:", err);
      return {
        sent: false,
        provider: "smtp",
        error: err instanceof Error ? err.message : "Failed via SMTP",
      };
    }
  }

  console.info(
    `[Email skipped] No RESEND_API_KEY or SMTP config set. Would send ${filename} to ${booking.attendee_email}.`
  );
  return { sent: false, error: "No email provider configured" };
}
