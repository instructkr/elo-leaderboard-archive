import { Nanum_Gothic } from "next/font/google";
import "./globals.css";
import Head from "next/head";

const inter = Nanum_Gothic({ subsets: ["latin"], weight: ['400', '700']});

export const metadata = {
  title: "챗봇 아레나 by instruct.kr",
  description: "한국어 언어모델 ELO 랭킹",
  openGraph: {
    title: '챗봇 아레나 by instruct.kr',
    description: '한국어 언어모델 ELO 랭킹',
    url: 'https://elo.instruct.kr',
    siteName: '인스트럭트.한국',
    images: [
      {
        url: 'https://elo.instruct.kr/og.png',
        width: 1200,
        height: 630,
      },
    ],
    locale: 'ko_KR',
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <Head>
        <meta property="og:image" content="./og.png" />
      </Head>
      <body className={`flex flex-col min-h-screen text-white bg-[#0d0c11] ${inter.className}`}>{children}</body>
    </html>
  );
}