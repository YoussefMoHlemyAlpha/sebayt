import "./globals.css";
import CartProvider from "@/components/CartProvider";

export const metadata = {
  title: "Learning Platform",
  description: "An online learning platform powered by SEBAYT.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" dir="auto" className="h-full antialiased" data-scroll-behavior="smooth">
      <body>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
