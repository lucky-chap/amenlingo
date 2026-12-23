import type { Metadata } from "next"
import "@fontsource-variable/dm-sans"
import "@fontsource-variable/lora"
import "@fontsource-variable/lora/wght-italic.css"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"

export const metadata: Metadata = {
  title: "SermonBridge",
  description:
    "Read live sermon captions or listen in English, French, or Spanish.",
  icons: { icon: "/bridge.svg" },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider defaultTheme="light">{children}</ThemeProvider>
      </body>
    </html>
  )
}
