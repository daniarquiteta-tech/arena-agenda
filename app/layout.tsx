import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://arena-agenda.vercel.app"),

  title: "Arena Agenda",

  description:
    "Sistema de gestão do Arena Sport & Bar.",

  applicationName: "Arena Agenda",

  manifest: "/manifest.webmanifest",

  icons: {
    icon: [
      {
        url: "/arena-icon-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/arena-icon-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
      },
    ],

    shortcut: "/arena-icon-192.png?v=3",

    apple: [
      {
        url: "/arena-icon-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  },

  appleWebApp: {
    capable: true,
    title: "Arena Agenda",
    statusBarStyle: "black",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0b",
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  display: "swap",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>

      <body className={`${geistSans.className} antialiased`}>

        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>

      </body>

    </html>
  );
}
