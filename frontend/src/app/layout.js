import "./globals.css";

export const metadata = {
  title: "SEBAYT | Build Your Own AI-Powered Learning Platform",
  description:
    "SEBAYT is the Shopify for learning platforms — design, brand, and monetize a complete LMS with built-in AI that generates and grades assessments, answers students inside every video, and aligns it all to Bloom's Taxonomy.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col bg-brand-dark text-white font-sans">
        {children}
      </body>
    </html>
  );
}
