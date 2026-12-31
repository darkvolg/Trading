import type { ReactNode } from "react";
import { BlogFooterCta } from "@/components/sections/BlogFooterCta";

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0a0a0f]">
      {children}
      <BlogFooterCta />
    </div>
  );
}
