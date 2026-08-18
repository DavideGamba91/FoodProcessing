import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Balaka's Best - Food Processing",
  description: "Price list, sales, stock and cost management",
};

/**
 * No webfont is loaded on purpose: the system font stack costs zero bytes,
 * which matters against the "initial load <= 3s on simulated 3G" requirement.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
