import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vision Assist",
  description: "Camera assistant that reads text, describes surroundings, and finds objects aloud.",
  applicationName: "Vision Assist",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Vision Assist",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
