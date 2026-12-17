import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sukari SACCO | Payments & Teller Governance",
  description: "Secure member payments, receipts, treasury and teller operations.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
