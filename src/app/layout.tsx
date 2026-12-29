import type { Metadata } from "next";
import "./globals.css";

import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
config.autoAddCss = false;

import ActivityRunner from "@/app/_components/ActivityRunner";
import NewPostButton from "@/app/_components/NewPostButton";
import { UnreadProvider } from "@/app/_components/UnreadProvider";
import TabBar from "@/app/_components/TabBar";
import TabSlide from "@/app/_components/TabSlide";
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
          <UnreadProvider>
            <ConfirmProvider>
              <Header />
              <TabSlide>{children}</TabSlide>
              <NewPostButton />
              <TabBar />
              {session && <ActivityRunner />}
            </ConfirmProvider>
          </UnreadProvider>
        </SessionProvider>
      </body>
    </html>
  );
};

export default RootLayout;
