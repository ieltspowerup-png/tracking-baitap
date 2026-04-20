import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Homework Tracker",
  description: "Production-ready MVP for class homework management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
