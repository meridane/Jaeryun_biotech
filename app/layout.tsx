import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "COLLECTA | Food Collection Operations",
  description: "Food-waste collection management for drivers and administrators."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
