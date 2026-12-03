import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title:
    "Funkaar Presents: Kavyam — An Evening with Manhar Seth | Vivekanand Auditorium MIT-WPU Kothrud Pune",
  description:
    "Book live seats at Vivekanand Auditorium MIT-WPU Kothrud Pune for Funkaar's flagship evening with Manhar Seth. Real-time seat selection, instant QR e-tickets, and Early Bird pricing.",
  openGraph: {
    title: "Funkaar Presents: An Evening with Manhar Seth",
    description:
      "Live at Vivekanand Auditorium MIT-WPU Kothrud Pune. Early Bird seats starting ₹400.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#07070a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&family=Playfair+Display:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[#07070a] text-zinc-100 selection:bg-[#e6b85c]/30 selection:text-[#fbe5ad]">
        <ToastProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
