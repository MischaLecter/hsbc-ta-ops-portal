import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HSBC Retail Bank EMEA — TA Ops Portal",
  description:
    "100% simulated Zero-PII executive demo: blind screening, human-in-the-loop approvals, and canonical governance.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
