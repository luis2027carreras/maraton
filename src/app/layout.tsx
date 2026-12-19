import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FitPlan", template: "%s · FitPlan" },
  description: "Three-day workout plans built around your goal and recent training.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
