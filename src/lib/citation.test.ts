import { expect, test } from "bun:test";
import { citationsToPlainText, dedupeCitationQuotes, describeCitation, HADITH_BOOK_NAMES, joinCitationLines } from "./citation";

test("citationsToPlainText strips citation tags into clean Arabic quotes", () => {
  const input =
    'قال تعالى: <quran id="2:255" surah="البقرة" ayah_number="255" match="exact">لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ</quran> وقال: <hadith id="bukhari:1.0" book="bukhari" grade="صحيح" match="exact">إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ</hadith> وقال: <book id="0:12:3" book_name="الزهد لأحمد بن حنبل" category_name="الرقائق" match="exact">نص الكتاب</book>';
  expect(citationsToPlainText(input)).toBe(
    "قال تعالى: «لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ» [البقرة: 255] وقال: «إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ» [صحيح البخاري، رقم 1] وقال: «نص الكتاب» [الزهد لأحمد بن حنبل]",
  );
});

test("citationsToPlainText leaves out the source of an isnad drawing", () => {
  const input =
    'طرقه:\n\n<isnad id="bukhari:1.0" shown="1" total="28">flowchart TD\np ==&gt; n1</isnad>\n\nرجاله ثقات.';
  expect(citationsToPlainText(input)).toBe("طرقه:\n\nرجاله ثقات.");
});

test("citationsToPlainText leaves plain prose untouched", () => {
  const prose = "نص عادي بدون أي وسوم";
  expect(citationsToPlainText(prose)).toBe(prose);
});

test("citationsToPlainText parses 3-part tafsir ids (book:surah:ayah) into digit refs", () => {
  const input =
    '<tafsir id="saadi:2:255" tafsir_book="saadi" match="fuzzy">نص التفسير</tafsir>';
  expect(citationsToPlainText(input)).toBe("«نص التفسير» [2:255]");
});

test("hadith book name map covers Sahih Muslim", () => {
  expect(HADITH_BOOK_NAMES.muslim).toBe("صحيح مسلم");
});

test("a chat tag and a note block describe the same source", () => {
  const chat = describeCitation("hadith", "bukhari:1.0", { book: "bukhari" });
  expect(describeCitation("hadith", "bukhari:1", { book: "bukhari" })).toEqual(chat);
  expect(chat).toEqual({
    ref: "hadith:bukhari:1",
    source: "صحيح البخاري · حديث 1",
    href: "https://sunnah.com/bukhari:1",
    copySuffix: "\nصحيح البخاري، حديث رقم 1",
  });
  expect(describeCitation("athar", "7:3", {}).ref).toBe(describeCitation("sunnah", "7:3", {}).ref);
  const tafsir = describeCitation("tafsir", "saadi:2:255", { surah: "البقرة" });
  expect([tafsir.source, tafsir.href]).toEqual(["تفسير السعدي · البقرة: 255", "/quran/2/255"]);
});

test("describeCitation drops the sanitizer's user-content- prefix", () => {
  expect(describeCitation("book", "user-content-17:20878:0@15560", {}).ref).toBe(
    describeCitation("book", "17:20878:0@15560", {}).ref,
  );
  expect(describeCitation("hadith", "user-content-bukhari:1.0", {})).toEqual(
    describeCitation("hadith", "bukhari:1.0", {}),
  );
});

test("joinCitationLines keeps a citation in one block, leaves prose paragraphs", () => {
  const msg = 'أول\n\n<athar id="9:642:51">كان\n\nمالك إماما</athar>\n\nآخر';
  expect(joinCitationLines(msg)).toBe('أول\n\n<athar id="9:642:51">كان\nمالك إماما</athar>\n\nآخر');
});

test("dedupeCitationQuotes drops a blockquote repeating the card above it", () => {
  const card =
    '<athar id="305:fc450:00000" book_name="السنة لعبد الله بن أحمد">١ - سَمِعْتُ أَبِي ﵀، يَقُولُ: " مَنْ قَالَ: الْقُرْآنُ مَخْلُوقٌ فَهُوَ عِنْدَنَا كَافِرٌ "،</athar>';
  const msg = `**السنة — أثر ١**\n\n> ${card}\n>\n> «سَمِعْتُ أَبِي رحمه الله، يَقُولُ: مَنْ قَالَ: الْقُرْآنُ مَخْلُوقٌ فَهُوَ عِنْدَنَا كَافِرٌ».`;
  expect(dedupeCitationQuotes(msg)).toBe(`**السنة — أثر ١**\n\n> ${card}`);
  expect(citationsToPlainText(msg)).toBe(
    "**السنة — أثر ١**\n\n> «١ - سَمِعْتُ أَبِي ﵀، يَقُولُ: \" مَنْ قَالَ: الْقُرْآنُ مَخْلُوقٌ فَهُوَ عِنْدَنَا كَافِرٌ \"،» [السنة لعبد الله بن أحمد]",
  );
});

test("dedupeCitationQuotes keeps prose after the card's echoed quote", () => {
  const msg = [
    "> <book id=\"4109:fc450:00077\" book_name=\"رسالة السجزي\">والحاصل أن إطلاق تكفير هؤلاء مأثور عن السلف</book>",
    ">",
    "> «والحاصل أن إطلاق تكفير هؤلاء مأثور عن السلف، لكن لا يكفر المعين منهم».",
    ">",
    "> ويذكر في الموضع نفسه معنى ذلك.",
  ].join("\n");
  expect(dedupeCitationQuotes(msg)).toBe(
    [
      "> <book id=\"4109:fc450:00077\" book_name=\"رسالة السجزي\">والحاصل أن إطلاق تكفير هؤلاء مأثور عن السلف</book>",
      ">",
      "> ويذكر في الموضع نفسه معنى ذلك.",
    ].join("\n"),
  );
});

test("dedupeCitationQuotes keeps a multi-line card body intact", () => {
  const msg = [
    "> <book id=\"4109:fc450:00077\" book_name=\"رسالة السجزي\">باب منه",
    "الملقي: سؤال",
    "الشيخ: جواب</book>",
    ">",
    "> «باب منه الملقي سؤال الشيخ جواب»",
  ].join("\n");
  expect(dedupeCitationQuotes(msg)).toBe(
    [
      "> <book id=\"4109:fc450:00077\" book_name=\"رسالة السجزي\">باب منه",
      "الملقي: سؤال",
      "الشيخ: جواب</book>",
    ].join("\n"),
  );
});

test("dedupeCitationQuotes leaves an unrelated blockquote alone", () => {
  const msg = [
    "> <athar id=\"1:2\">نص الأثر</athar>",
    ">",
    "> «اقتباس مختلف تمامًا لا علاقة له بالأثر»",
  ].join("\n");
  expect(dedupeCitationQuotes(msg)).toBe(msg);
});

test("curated fc450 tags use book_name/author/page and study kind", () => {
  const hadith = describeCitation("hadith", "519:fc450:00002", {
    book_name: "عمدة الأحكام - ت القاسم",
    author: "عبد الغني المقدسي",
    category_name: "كتب السنة",
    page_start: "7",
  });
  expect(hadith.ref).toBe("hadith:519:fc450:00002");
  expect(hadith.source).toBe("عمدة الأحكام - ت القاسم · عبد الغني المقدسي · كتب السنة · صفحة 7");
  expect(hadith.href).toBeNull();

  const tafsir = describeCitation("tafsir", "38:fc450:05424", {
    book_name: "تفسير الطبري",
    page_start: "12",
  });
  expect(tafsir.source).toBe("تفسير الطبري · صفحة 12");
  expect(tafsir.href).toBeNull();

  const study = describeCitation("study", "5821:fc450:00047", {
    book_name: "شرح التجريد الصريح",
    author: "عبد الكريم الخضير",
  });
  expect(study.ref).toBe("study:5821:fc450:00047");
  expect(study.source).toBe("شرح التجريد الصريح · عبد الكريم الخضير");
  expect(citationsToPlainText('<study id="5821:fc450:00047" book_name="شرح التجريد الصريح" page_start="13">مفردات الحديث</study>')).toBe("«مفردات الحديث» [شرح التجريد الصريح]");
});
