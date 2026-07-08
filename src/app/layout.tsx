import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Botbase — AI chatbots for your website',
  description:
    'Train an AI chatbot on your website content and embed it anywhere with one script tag.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">{children}</body>
    </html>
  );
}
