import "./globals.css";

export const metadata = {
  title: "Learning Platform",
  description: "An online learning platform powered by SEBAYT.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-brand-blue text-white font-sans">
        {children}
      </body>
    </html>
  );
}
