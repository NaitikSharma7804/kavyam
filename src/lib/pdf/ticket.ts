import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import type { BookingRecord, EventRecord } from "@/types";
import { formatEventDate, formatEventTime } from "@/lib/utils";

/**
 * Generates a cinematic perforated-edge PDF pass with an embedded QR code.
 * Uses WinAnsi-safe text ("INR" / "Rs.") for built-in PDF fonts.
 */
export async function generateTicketPdf(params: {
  booking: BookingRecord;
  event: EventRecord;
}): Promise<Uint8Array> {
  const { booking, event } = params;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([680, 320]);
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Colors
  const bgDark = rgb(0.045, 0.045, 0.065);
  const cardSurface = rgb(0.085, 0.085, 0.115);
  const stubSurface = rgb(0.11, 0.105, 0.14);
  const gold = rgb(0.9, 0.72, 0.36);
  const goldMuted = rgb(0.65, 0.52, 0.28);
  const white = rgb(0.96, 0.96, 0.97);
  const muted = rgb(0.62, 0.63, 0.68);
  const emerald = rgb(0.22, 0.78, 0.55);

  const stubX = 475;

  // Base background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: bgDark,
  });

  // Main ticket surface
  page.drawRectangle({
    x: 16,
    y: 16,
    width: stubX - 16,
    height: height - 32,
    color: cardSurface,
    borderColor: goldMuted,
    borderWidth: 1,
  });

  // Right stub surface
  page.drawRectangle({
    x: stubX,
    y: 16,
    width: width - stubX - 16,
    height: height - 32,
    color: stubSurface,
    borderColor: goldMuted,
    borderWidth: 1,
  });

  // Gold top accent strip
  page.drawRectangle({
    x: 16,
    y: height - 22,
    width: width - 32,
    height: 6,
    color: gold,
  });

  // Perforated vertical divider line
  for (let y = 26; y < height - 26; y += 10) {
    page.drawRectangle({
      x: stubX - 0.5,
      y,
      width: 1,
      height: 5,
      color: goldMuted,
    });
  }

  // Top & bottom semicircular punch cutouts
  page.drawCircle({
    x: stubX,
    y: 16,
    size: 10,
    color: bgDark,
  });
  page.drawCircle({
    x: stubX,
    y: height - 16,
    size: 10,
    color: bgDark,
  });

  // --- LEFT MAIN PASS ---
  const leftX = 36;

  // Organizer emblem badge
  page.drawRectangle({
    x: leftX,
    y: height - 62,
    width: 78,
    height: 20,
    color: gold,
  });
  page.drawText("FUNKAAR", {
    x: leftX + 11,
    y: height - 56,
    size: 10,
    font: fontBold,
    color: bgDark,
  });

  page.drawText("OFFICIAL E-TICKET  |  ADMIT " + booking.seat_count, {
    x: leftX + 90,
    y: height - 55,
    size: 9,
    font: fontBold,
    color: gold,
  });

  // Event title (truncate cleanly if very long)
  const titleText =
    event.title.length > 48 ? event.title.slice(0, 45) + "..." : event.title;
  page.drawText(titleText, {
    x: leftX,
    y: height - 92,
    size: 15,
    font: fontBold,
    color: white,
  });

  // Performer highlight
  page.drawText(`FEATURING ${event.performer_name.toUpperCase()}`, {
    x: leftX,
    y: height - 111,
    size: 11,
    font: fontBold,
    color: gold,
  });

  // Metadata grid Row 1: Venue & Date/Time
  page.drawText("VENUE", {
    x: leftX,
    y: height - 142,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  const venueDisplay =
    event.venue.length > 28 ? event.venue.slice(0, 28) : event.venue;
  const venueSub =
    event.venue.length > 28 ? event.venue.slice(28).trim() : "";
  page.drawText(venueDisplay, {
    x: leftX,
    y: height - 155,
    size: 9.5,
    font: fontBold,
    color: white,
  });
  if (venueSub) {
    page.drawText(venueSub, {
      x: leftX,
      y: height - 166,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
  }

  page.drawText("DATE & TIME", {
    x: leftX + 205,
    y: height - 142,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(
    `${formatEventDate(event.event_date)} • ${formatEventTime(event.event_date)}`,
    {
      x: leftX + 205,
      y: height - 156,
      size: 10,
      font: fontBold,
      color: white,
    }
  );

  // Metadata grid Row 2: Seats & Tier
  page.drawText("SELECTED SEATS", {
    x: leftX,
    y: height - 186,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  const seatsStr = booking.seat_labels.join(", ");
  page.drawText(seatsStr.length > 34 ? seatsStr.slice(0, 31) + "..." : seatsStr, {
    x: leftX,
    y: height - 201,
    size: 13,
    font: fontBold,
    color: gold,
  });

  page.drawText("TIER / PASS", {
    x: leftX + 275,
    y: height - 186,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(booking.pricing_tier_label.toUpperCase(), {
    x: leftX + 275,
    y: height - 201,
    size: 10.5,
    font: fontBold,
    color: emerald,
  });

  // Divider line
  page.drawRectangle({
    x: leftX,
    y: 94,
    width: stubX - leftX - 24,
    height: 0.75,
    color: rgb(0.22, 0.22, 0.28),
  });

  // Attendee & Payment Receipt details
  page.drawText("ATTENDEE", {
    x: leftX,
    y: 78,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(
    `${booking.attendee_name} (${booking.attendee_college.slice(0, 24)})`,
    {
      x: leftX,
      y: 65,
      size: 9.5,
      font: fontRegular,
      color: white,
    }
  );

  page.drawText("AMOUNT PAID", {
    x: leftX + 275,
    y: 78,
    size: 7.5,
    font: fontBold,
    color: muted,
  });
  page.drawText(`INR ${booking.total_amount}`, {
    x: leftX + 275,
    y: 65,
    size: 10,
    font: fontBold,
    color: white,
  });

  page.drawText(`BOOKING ID: ${booking.booking_code}`, {
    x: leftX,
    y: 38,
    size: 8,
    font: fontBold,
    color: muted,
  });

  const paymentDisplay = booking.razorpay_payment_id || "OFFLINE / MANUAL";
  page.drawText(`PAYMENT: ${paymentDisplay}`, {
    x: leftX + 175,
    y: 38,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  page.drawText(
    `ISSUED: ${new Date(booking.created_at).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
    })}`,
    {
      x: leftX,
      y: 25,
      size: 7.5,
      font: fontRegular,
      color: muted,
    }
  );

  // --- RIGHT QR STUB ---
  const qrBuffer = await QRCode.toBuffer(booking.qr_token, {
    width: 240,
    margin: 1,
    color: {
      dark: "#0b0b10",
      light: "#ffffff",
    },
  });

  const qrImage = await pdfDoc.embedPng(qrBuffer);
  const qrSize = 132;
  const stubCenter = stubX + (width - 16 - stubX) / 2;

  page.drawText("ENTRY PASS", {
    x: stubCenter - 32,
    y: height - 52,
    size: 10,
    font: fontBold,
    color: gold,
  });

  // White card behind QR for crisp contrast
  page.drawRectangle({
    x: stubCenter - qrSize / 2 - 6,
    y: height - 196,
    width: qrSize + 12,
    height: qrSize + 12,
    color: rgb(1, 1, 1),
  });

  page.drawImage(qrImage, {
    x: stubCenter - qrSize / 2,
    y: height - 190,
    width: qrSize,
    height: qrSize,
  });

  page.drawText(booking.booking_code, {
    x: stubCenter - 38,
    y: 86,
    size: 11,
    font: fontBold,
    color: white,
  });

  page.drawText("SCAN AT AUDITORIUM GATE", {
    x: stubCenter - 58,
    y: 66,
    size: 7.5,
    font: fontBold,
    color: gold,
  });

  page.drawText("Valid for single entry only", {
    x: stubCenter - 46,
    y: 38,
    size: 7,
    font: fontRegular,
    color: muted,
  });

  return await pdfDoc.save();
}
