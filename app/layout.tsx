import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop — Borrow what you need. Lend what you don't.",
  description: "A neighborhood tool-lending board with automated workflows.",
};

const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

/**
 * Clerk + Convex providers are env-gated: with no keys the app runs in a
 * clearly-labelled demo mode (seeded data, demo users) so reviewers can run
 * it with zero accounts. Add keys in .env.local for the real integration.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const body = <ConvexClientProvider>{children}</ConvexClientProvider>;
  return (
    <html lang="en">
      <body>
        {clerkKey ? (
          <ClerkProvider publishableKey={clerkKey}>{body}</ClerkProvider>
        ) : (
          body
        )}
      </body>
    </html>
  );
}
