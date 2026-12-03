import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Office Chat",
  description:
    "Real-time text, image, and file sharing app for office use",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full overflow-hidden antialiased">
      <body className="h-full overflow-hidden font-sans">{children}</body>
    </html>
  );
}
