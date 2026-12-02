import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ViewerProvider } from "@/components/viewer-context";
import { getCurrentContext } from "@/server/auth/context";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Cached per request: the header performs the same lookup.
  const context = await getCurrentContext();

  return (
    <ViewerProvider userId={context?.id ?? null}>
      <div className="flex min-h-dvh flex-col bg-background">
        <SiteHeader variant="site" />
        <main id="main" className="relative z-10 flex-1 bg-background">
          {children}
        </main>
        <SiteFooter />
      </div>
    </ViewerProvider>
  );
}
