import type { Metadata } from 'next';
import './globals.css';
import Providers from './providers';

export const metadata: Metadata = {
  title: 'CareerOS AI — Your Intelligent Career Operating System',
  description: 'Manage your entire job search, resumes, contacts, interview prep, and pipeline analytics in one unified, AI-powered workspace.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className="h-full">
      <body className="h-full animate-fade-in">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
