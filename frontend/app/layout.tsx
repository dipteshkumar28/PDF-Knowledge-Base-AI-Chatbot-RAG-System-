import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Knowledge Base AI Chatbot (RAG System)",
  description: "Ask questions grounded in your uploaded documents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
