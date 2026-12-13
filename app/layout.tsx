import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Grading Assistant · Your grading workspace",
  description:
    "Turn a rubric and a batch of submissions into transparent, reviewable grades.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
