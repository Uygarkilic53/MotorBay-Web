import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { AiChatDrawer } from "@/components/ai-chat-drawer";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { AuthProvider } from "@/providers/auth-provider";
import { NotificationsProvider } from "@/providers/notifications-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: {
    default: "MotorBay — Verified Dealerships & Automotive Marketplace",
    template: "%s | MotorBay",
  },
  description:
    "Discover verified dealerships, detailed damage reports, and quality pre-owned vehicles across Turkey on MotorBay.",
};

interface RootLayoutProps {
  children: ReactNode;
}

const PRE_HYDRATION_SCRIPT = `(function(){try{var t=localStorage.getItem("motorbay_theme");if(t==="DARK"){document.documentElement.classList.add("dark");}else if(t==="LIGHT"){document.documentElement.classList.remove("dark");}var l=localStorage.getItem("motorbay_lang");if(l==="TR"){document.documentElement.lang="tr";}else if(l==="EN"){document.documentElement.lang="en";}}catch(e){}})();`;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased transition-colors duration-200 dark:bg-[#0B1120] dark:text-[#F8FAFC]">
        <AuthProvider>
          <NotificationsProvider>
            <div className="flex min-h-screen flex-col">
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
            <AiChatDrawer />
          </NotificationsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
