"use client";
import dynamic from "next/dynamic";

// Ultron uses localStorage, mic and speech APIs, so it only renders in the browser.
const Ultron = dynamic(() => import("@/components/Ultron"), { ssr: false });

export default function Home() {
  return <Ultron />;
}
