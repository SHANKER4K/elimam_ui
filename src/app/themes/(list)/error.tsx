"use client";

import { ErrorCard } from "@/components/error-card";

export default function ThemesError({ retry }: { retry: () => void }) {
  return <ErrorCard message="تعذّر تحميل المواضيع. أعد المحاولة" action="أعد التحميل" onAction={retry} />;
}
