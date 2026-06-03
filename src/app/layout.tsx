import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Image QA",
  description: "Minimal chat to QA images via n8n workflow"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
