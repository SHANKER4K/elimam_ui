"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { IsnadButton } from "@/components/isnad-tree";
import { formatHadithCitation } from "@/lib/citation";
import { copyToClipboard } from "@/lib/clipboard";
import { readerIsnadId } from "@/lib/isnad";

interface HadithDetailActionsProps {
  text: string;
  textEn: string | null;
  bookNameAr: string;
  bookSlug: string;
  hadithNumber: number;
  narrator: string | null;
}

export function HadithDetailActions({
  text,
  textEn,
  bookNameAr,
  bookSlug,
  hadithNumber,
  narrator,
}: HadithDetailActionsProps) {
  const [copiedEn, setCopiedEn] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const citationAr = formatHadithCitation(text, bookNameAr, hadithNumber, narrator);

  const handleCopyEn = async () => {
    if (!textEn) return;
    const citation = `${textEn}\n\n(${bookNameAr} - Hadith ${hadithNumber}${narrator ? `, Narrator: ${narrator}` : ""})`;
    const ok = await copyToClipboard(citation);
    if (ok) {
      setCopiedEn(true);
      toast.success("تم النسخ بنجاح — English");
      setTimeout(() => setCopiedEn(false), 2000);
    } else {
      toast.error("فشل في النسخ");
    }
  };

  const handleCopyAll = async () => {
    const url = window.location.href;
    const parts = [citationAr];
    if (textEn) {
      parts.push(`${textEn}\n\n(${bookNameAr} - Hadith ${hadithNumber})`);
    }
    parts.push(url);
    const ok = await copyToClipboard(parts.join("\n\n---\n\n"));
    if (ok) {
      setCopiedAll(true);
      toast.success("تم النسخ — عربي + إنجليزي + رابط");
      setTimeout(() => setCopiedAll(false), 2000);
    } else {
      toast.error("فشل في النسخ");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 pt-2">
      <CopyButton text={text} citationText={citationAr} />
      {textEn && (
        <Button variant="ghost" size="sm" onClick={handleCopyEn}>
          {copiedEn ? <Check className="size-4" /> : <Copy className="size-4" />}
          English
        </Button>
      )}
      <Button variant="ghost" size="sm" onClick={handleCopyAll}>
        {copiedAll ? <Check className="size-4" /> : <Copy className="size-4" />}
        الكل
      </Button>
      <IsnadButton isnad={readerIsnadId(bookSlug, hadithNumber)} />
    </div>
  );
}
