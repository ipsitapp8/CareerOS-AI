import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import Providers from './providers';
import { THEME_INIT_SCRIPT } from '@/lib/theme';
import { env } from '@/config/env';

const title = 'CareerOS AI — Your Intelligent Career Operating System';
const description =
  'Track every application on a drag-and-drop pipeline, tailor resumes with ATS-style scoring, prep for interviews, and see your funnel metrics — in one workspace.';

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXTAUTH_URL),
  title: {
    default: title,
    // Dashboard pages set only their own name; this frames it.
    template: '%s · CareerOS AI',
  },
  description,
  applicationName: 'CareerOS AI',
  keywords: [
    'job search tracker',
    'application pipeline',
    'resume optimizer',
    'ATS score',
    'interview preparation',
    'career analytics',
  ],
  openGraph: {
    type: 'website',
    siteName: 'CareerOS AI',
    title,
    description,
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Matches the dark surface so mobile browser chrome doesn't flash white on load.
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0b0d12' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full">
      <body className="h-full animate-fade-in">
        {/*
          Applies the persisted theme before first paint. `beforeInteractive` injects it into
          the server HTML ahead of any Next module — a bare <script> element rendered by a
          React component is never executed on client navigation, which React warns about.

          `suppressHydrationWarning` on <html> is required because this mutates the element
          before React hydrates, which is exactly the intent: without it the page paints in
          the default theme and then snaps to the user's choice.
        */}
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
