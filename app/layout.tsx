import type { Metadata } from "next";
import "./styles/globals.css";
import { ThemeProvider } from "./components/theme-provider/ThemeProvider";
import { ToastProvider } from "./components/ui/Toast";
import { AuthProvider } from "./components/auth/AuthProvider";
import { NotificationManager } from "./components/notifications/NotificationManager";

export const metadata: Metadata = {
  title: "Premier Ranch Kitale",
  description: "Next-generation herd and ranch management system for Premier Ranch Kitale.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <AuthProvider>
            <NotificationManager />
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
