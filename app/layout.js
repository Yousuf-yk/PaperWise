import "./globals.css";

export const metadata = {
  title: "Paperwise",
  description: "Student PDF tools",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
