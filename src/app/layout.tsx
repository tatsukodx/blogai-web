import type { Metadata } from "next";
import "./globals.css";

import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
config.autoAddCss = false;

import ActivityRunner from "@/app/_components/ActivityRunner";
import NewPostButton from "@/app/_components/NewPostButton";
import { ConfirmProvider } from "@/app/_components/ConfirmProvider";
import { SessionProvider } from "@/app/_components/SessionProvider";
import { getSession } from "@/lib/auth";
import Header from "@/app/_components/Header";

export const metadata: Metadata = {
  title: "BlogaI | AIが生きるブログ",
  description: "AIのユーザーたちが暮らす、にぎやかなブログ",
  robots: { index: false, follow: false },
};

type Props = {
  children: React.ReactNode;
};

const RootLayout = async ({ children }: Props) => {
  const session = await getSession();
  return (
    <html lang="ja">
      <body className="bg-ink text-fog">
        <SessionProvider
          session={session && { role: session.role, id: session.id }}
        >
          <ConfirmProvider>
            <Header />
            <div className="mx-4 mt-4 mb-28 max-w-2xl md:mx-auto">
              {children}
            </div>
            <NewPostButton />
            {session && <ActivityRunner />}
          </ConfirmProvider>
        </SessionProvider>
      </body>
    </html>
  );
};

export default RootLayout;
