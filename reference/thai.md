# Thai on a page

For any screen, email or document with Thai text in it. The first half is how it looks, the
second how it reads. `scripts/shot.mjs` checks the parts marked with ✓ by itself.

## How it looks

- ✓ **Mark it.** `<html lang="th">`, or `lang="th"` on the Thai part of a page in two
  languages. Screen readers and spell checkers depend on it.
- ✓ **Use a typeface that has Thai letters.** With one that has none, the browser swaps in
  another for the Thai alone, and the page looks like two pages. Free ones: Noto Sans Thai, IBM
  Plex Sans Thai, Prompt and Kanit have no loops and suit headings and short text. Sarabun,
  Noto Sans Thai Looped and IBM Plex Sans Thai Looped have loops and are easier in long text
  and for older readers. Name the Thai face first only when its Latin letters fit too.
- ✓ **Give lines room.** Thai stacks a vowel and a tone mark above a letter and puts vowels
  below. Body text: line height 1.6 to 1.8. Headings: 1.35 or more, where English would take 1.1.
- ✓ **No letter spacing,** wide or tight. It is made for separate capitals, and Thai has none.
- ✓ **Never `word-break: break-all`.** It cuts inside a word. Browsers find Thai word ends with
  a dictionary, so leave the default.
- **Check every line break by reading it.** The dictionary does not know names and new words.
  Keep a name whole with `white-space: nowrap` on a span, put `<wbr>` between phrases in a
  headline, and use `text-wrap: balance`. Do not justify: with no spaces, the gaps get huge.
- **A label in capitals does nothing in Thai.** Use weight, colour or size to set it apart.
- **No italics.** Few Thai faces have one, and the browser's slant looks broken.
- **Size.** Thai looks smaller than Latin at the same size. 16px is the least for body text,
  17 or 18px is better.
- **Masks and tight boxes cut the marks off.** Look at ปี่ ญี่ปุ่น กุ้ง ฐิติ in each one.
- **Text that animates in pieces** is split by word, never by letter: a split letter loses its
  vowels. `new Intl.Segmenter('th', { granularity: 'word' })` gives the words.

## What the code must know

- Thai has no spaces between words. Counting words, cutting a preview and searching need
  `Intl.Segmenter`. Cut at a `grapheme`, never at a character, or a tone mark is left alone.
- Sort with `localeCompare(b, 'th')`. Plain sorting puts เ แ โ ใ ไ after every other letter.
- `toLocaleDateString('th-TH')` gives the Buddhist year (2569 for 2026). Shops and offices use
  it. For the other one: `'th-TH-u-ca-gregory'`. Pick one for the whole app.
- Money: `฿1,250` or `1,250 บาท`, one of them everywhere. Ordinary digits, not ๑๒๓.
- Phone numbers: `081-234-5678`, and accept them with or without the dashes.
- An address is ตำบล/แขวง, อำเภอ/เขต, จังหวัด and รหัสไปรษณีย์, in that order. A name may have
  no middle name and a long surname: one name box is often enough.

## How it reads

Write it in Thai from the start. Thai turned out of an English sentence is correct and still
sounds like a machine. Say each line aloud as a shop owner would say it to a customer.

| Sounds translated | Sounds Thai |
|---|---|
| ทำการบันทึกข้อมูลเรียบร้อยแล้ว | บันทึกแล้ว |
| กรุณาทำการกรอกข้อมูลของคุณให้ครบถ้วน | กรอกข้อมูลให้ครบก่อนนะคะ |
| คำสั่งซื้อของคุณถูกส่งแล้ว | ส่งของให้แล้ว |
| มีความสะดวกในการใช้งาน | ใช้ง่าย |
| คุณแน่ใจหรือไม่ว่าคุณต้องการลบรายการนี้? | ลบรายการนี้เลยไหม |
| เกิดข้อผิดพลาดขึ้น กรุณาลองใหม่อีกครั้งในภายหลัง | บันทึกไม่ได้ ลองใหม่อีกครั้ง |
| ไม่พบผลลัพธ์ที่ตรงกับการค้นหาของคุณ | ไม่เจอ "กุหลาบ" ลองคำอื่นดู |

- Drop คุณ and ของคุณ where it is clear whose it is. English needs "your", Thai does not.
- Use the verb alone: ตรวจสอบ, not ทำการตรวจสอบ. The adjective alone: สวย, not มีความสวยงาม.
- ถูก is for what happens to someone against their will (ถูกปรับ, ถูกโกง). Elsewhere say who
  does it, or drop it.
- Break long sentences joined with ซึ่ง, โดย and ที่ into two.
- Spaces go between phrases, and around numbers and English words. No full stop at the end,
  and hardly any commas.
- One voice through the whole app: with ครับ or ค่ะ, or without. Buttons never take one.
  Statements end in ค่ะ, questions in คะ, and it is นะคะ, never นะค่ะ.
- A button is a short verb: บันทึก, ยกเลิก, ลบ, ถัดไป, ย้อนกลับ, เข้าสู่ระบบ, ชำระเงิน, หยิบใส่ตะกร้า.
- An error says what to do next. Nobody is blamed.
- Use the words the customers use, English ones included, if that is what they say.

**Words advertising has worn out.** Say the fact instead: ยกระดับ, ตอบโจทย์ทุกความต้องการ,
ครบวงจร, ไร้รอยต่อ, อย่างแท้จริง, ในยุคดิจิทัล, ไม่ใช่แค่...แต่คือ..., สัมผัสประสบการณ์.

**Often misspelt:** อนุญาต, สังเกต, โอกาส, ลายเซ็น, อีเมล, เว็บไซต์, ลิงก์, คลิก, แอป, อัปเดต,
อัปโหลด, อินเทอร์เน็ต, ออฟฟิศ, คุกกี้, แพ็กเกจ.

The user reads Thai better than you. For a name, a slogan or anything printed, show them the
line and ask.
