import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Creator Network", template: "%s · Creator Network" },
  description: "Grow your YouTube channel through honest peer feedback and real collaboration with other creators.",
};
// Gives server work (sign-up, emails, YouTube checks) enough time on Vercel.
export const maxDuration = 30;
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
