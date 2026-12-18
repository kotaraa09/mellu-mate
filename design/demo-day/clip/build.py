# Writes index.html, the Demo Day clip, from the shot list in ../video.md and the look in ../style.md.
# Every element is written into the HTML (HyperFrames reads a static page); GSAP only moves them.
#   python build.py   then   npx hyperframes check   and   npx hyperframes render
import html, json, shutil, os

# The pictures are copies, made here so git holds each one once.
COPY = {'hero-light.png': '../../../docs/assets/hero-light.png', 'logo.png': '../../../docs/assets/logo.png',
        'blueprint.png': '../footage/skills/blueprint.png', 'store-plain.png': '../storefront/review/plain/desktop-1.png',
        'store-phen.png': '../storefront/review/phenomenal/desktop-1.png', 'store-phen-bath.png': '../storefront/review/phenomenal/desktop-3.png',
        **{f'{n}.png': f'../footage/puifai-app/{n}.png' for n in ['m01-first', 'm02-day', 'm03-time', 'm04-phone-error', 'm05-confirm', 'm07-owner', 'd01-desktop']}}
os.makedirs('assets/img', exist_ok=True)
for to, frm in COPY.items(): shutil.copyfile(frm, f'assets/img/{to}')

P = json.load(open('assets/papers.json', encoding='utf-8'))
E = lambda s: html.escape(s, quote=True)

# segment: id, start, duration, subtitle
SEG = [
    ('s0', 0, 4, 'เจ้าของร้านพิมพ์ขอแค่บรรทัดเดียว'),
    ('s1', 4, 12, 'ก่อนสร้าง Claude ถามเรื่องร้าน ทั้งราคา เวลาเปิด และสิ่งที่ห้ามเกิด'),
    ('s2', 16, 14, 'จดสิ่งที่ห้ามพลาด สร้าง ตรวจด้วยเทสต์ แล้วดูหน้าจอจริงก่อนบอกว่าเสร็จ'),
    ('s3', 30, 5, 'ทุกอย่างถูกจดไว้ เปิดวันรุ่งขึ้นก็ทำต่อได้ทันที'),
    ('s4', 36.4, 7.6, 'โจทย์เดียวกัน สกิล phenomenal ออกแบบหน้าร้าน แล้วให้กรรมการให้คะแนน'),
    ('s5', 44, 6, 'สกิลที่เราสร้างเอง: ระดมไอเดีย วาดแผนผังแอป และตัดต่อวิดีโอ'),
    ('s6', 50, 6, 'เราศึกษา repo ชั้นนำ 41 ตัว แต่ภาระต่อเทิร์นเบากว่า ECC ราว 13 เท่า'),
    ('s7', 56, 10, 'ตัวคุมทุกตัวมาจากงานวิจัย 117 ฉบับ ว่า AI เขียนโค้ดพลาดตรงไหน'),
    ('s8', 67, 5, 'ทดลองนำร่อง ได้ครบ 13 ข้อ และยังมีอีกเยอะ ติดตั้งฟรี'),
]
TOTAL = 72
OV = 1.0  # each scene stays on screen this long into the next, so nothing ever cuts
tl = []  # GSAP lines, absolute times
def T(line): tl.append(line)

# The shared motion vocabulary: one curve family, depth on every entrance.
IN = 'ease:"expo.out"'
def in3d(sel, t, d=0.9, stagger=0, rx=-28, ry=0, y=110, sc=0.86, blur=14, extra=''):
    st = f',stagger:{stagger}' if stagger else ''
    T(f'tl.from({sel},{{opacity:0,y:{y},rotateX:{rx},rotateY:{ry},scale:{sc},filter:"blur({blur}px)",duration:{d},{IN}{st}{extra}}},{t:.2f});')

body = []
def seg_open(i, attrs=''):
    sid, st, du, _ = SEG[i]
    du = du + (0 if sid == 's1' else OV if i < len(SEG) - 1 else 0)  # s1 ends under the lilac sheet
    return f'<div id="{sid}" class="clip seg" data-start="{st}" data-duration="{du:.2f}" data-track-index="0"{attrs}>'

CURSOR = '<svg viewBox="0 0 32 32" width="56" height="56"><path d="M5 3 L5 26 L11 20 L15.5 29 L19.5 27 L15 18.5 L23 18.5 Z" fill="#2c2a33" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>'

# ---- s0: the one-line request ----
REQ = 'อยากได้เว็บจองคิวร้านอาบน้ำตัดขนน้องหมาน้องแมว "ปุยฝ้าย"'
CHAT = f'<div class="in"><span class="who">คุณ</span><span class="typed"><span id="{{tid}}">{E(REQ)}</span>{{caret}}</span></div>'
body.append(seg_open(0) + f'''
  <div class="cam" id="s0cam"><div class="chatbox st" id="chat">{CHAT.format(tid="s0text", caret='<span class="caret" id="s0caret"></span>')}</div></div>
</div>''')
body.append(f'<div id="cur0" class="clip cursor" data-start="0" data-duration="1.4" data-track-index="5">{CURSOR}</div>')
T('tl.fromTo("#s0cam",{scale:1},{scale:1.05,duration:4,ease:"none"},0);')
in3d('"#chat"', 0.0, d=1.0, rx=-20, y=60, sc=0.9)
T('tl.fromTo("#cur0",{x:1500,y:920,opacity:0},{x:560,y:540,opacity:1,duration:0.7,ease:"power3.inOut"},0.05);')
T('tl.to("#cur0",{scale:0.82,duration:0.08,yoyo:true,repeat:1,ease:"power2.inOut"},0.78);')
T('tl.to("#cur0",{opacity:0,x:600,y:600,duration:0.4,ease:"power2.in"},1.0);')
T('tl.fromTo("#s0text",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:2.4,ease:"steps(44)"},0.95);')
T('tl.fromTo("#s0caret",{x:0},{x:1290,duration:2.4,ease:"steps(44)"},0.95);')
# hand-over: the request rises and becomes the header of the next scene
T('tl.to("#chat",{y:-372,scale:0.5,duration:1.0,ease:"expo.inOut"},3.6);')

# ---- s1: kickoff asks first (questions and answers from footage/puifai-conversation.md) ----
QA = [
    ('บริการและราคา', 'ร้านมี 4 อย่างค่ะ 350–800 บาท', 'pink', 90, 270),
    ('เวลาเปิด', 'อังคาร–อาทิตย์ 10:00–19:00 ฟายคนเดียว', 'sky', 710, 250),
    ('ลูกค้ากรอกอะไร', 'ชื่อ เบอร์โทร กับชื่อน้อง', 'mint', 1330, 280),
    ('หน้าตาของเว็บ', 'น่ารักสีพาสเทล เข้ากับสติกเกอร์ร้าน', 'butter', 140, 600),
    ('ถ้ามีคนจองตัดหน้า', 'ให้เลือกเวลาอื่น ไม่ต้องกรอกใหม่', 'peach', 760, 630),
    ('หน้าสำหรับเจ้าของร้าน', 'รหัส 4 ตัว ดูคิวรายวัน ยกเลิกได้', 'lilac', 1370, 590),
]
cards = ''.join(f'<div class="qa st {c}" id="q{i}" style="left:{x}px;top:{y}px"><div class="in"><div class="q">{E(q)}</div><div class="a"><span>“{E(a)}”</span></div></div></div>' for i, (q, a, c, x, y) in enumerate(QA))
body.append(seg_open(1) + f'''
  <div class="cam" id="s1cam">
  <div class="chatbox st reqchip" id="reqchip">{CHAT.format(tid="s1text", caret='')}</div>
  <div class="qwrap" id="qwrap" data-layout-allow-overlap>{cards}</div>
  <div class="ready st" id="ready" data-layout-allow-overlap><div class="in"><div class="rt">Ready?</div>
    <ul><li>บริการ 4 อย่าง พร้อมราคาและเวลา</li><li>ห้าม: คิวซ้อน จองย้อนหลัง จองวันจันทร์</li><li>หน้าเจ้าของร้าน รหัส 4 หลัก</li></ul>
    <div class="btn" id="go">เริ่มสร้างเลย</div></div></div></div>
</div>''')
T('tl.fromTo("#reqchip",{opacity:0},{opacity:1,duration:0.3,ease:"none"},4.5);')
T('tl.fromTo("#s1cam",{scale:1},{scale:1.04,duration:12,ease:"none"},4);')
for i in range(6):
    in3d(f'"#q{i}"', 4.6 + i * 0.45, rx=-30, ry=(-22 if i % 3 == 0 else 22 if i % 3 == 2 else 0), y=140)
    T(f'tl.from("#q{i} .a span",{{yPercent:110,duration:0.6,{IN}}},{5.2 + i*0.45 + 0.6:.2f});')
T('tl.to("#qwrap",{scale:0.9,opacity:0.22,filter:"blur(5px)",duration:0.8,ease:"power3.inOut"},10.3);')
in3d('"#ready"', 10.6, d=1.0, rx=-40, y=160, sc=0.8, blur=18)
body.append(f'<div id="cur1" class="clip cursor" data-start="11.8" data-duration="2.0" data-track-index="5">{CURSOR}</div>')
T('tl.fromTo("#cur1",{x:1560,y:980,opacity:0},{x:726,y:603,opacity:1,duration:1.0,ease:"power3.inOut"},11.9);')
T('tl.to("#cur1",{scale:0.82,duration:0.08,yoyo:true,repeat:1,ease:"power2.inOut"},12.95);')
T('tl.to("#go",{scale:0.93,duration:0.1,yoyo:true,repeat:1,ease:"power2.inOut"},12.95);')
T('tl.to("#cur1",{opacity:0,duration:0.3,ease:"none"},13.3);')
# hand-over: the button grows into a lilac sheet, which then sweeps up to open the next scene
body.append('<div id="sheet" class="clip sheet" data-start="13.1" data-duration="3.7" data-track-index="5"><div class="sheetT" id="sheetT"><span>Claude เริ่มทำงาน</span></div></div>')
T('tl.fromTo("#sheet",{clipPath:"inset(573px 1061px 431px 606px round 18px)"},{clipPath:"inset(0px 0px 0px 0px round 0px)",duration:1.0,ease:"expo.inOut"},13.15);')
T('tl.from("#sheetT span",{yPercent:110,duration:0.7,ease:"expo.out"},14.0);')
T('tl.to("#sheetT span",{yPercent:-110,duration:0.5,ease:"expo.in"},15.4);')
T('tl.to("#sheet",{clipPath:"inset(0px 0px 1080px 0px round 0px)",duration:0.9,ease:"expo.inOut"},15.8);')

# ---- s2: the work, as a conveyor of five stations ----
TESTS = ['✔ ยกเลิกแล้วเวลานั้นกลับมาว่าง', '✔ ปฏิเสธ: ย้อนหลัง, วันจันทร์, เลยเวลาปิด', '✔ งานที่เสร็จพอดี 19:00 จองได้', '✔ เบอร์เดียวจองค้างได้ไม่เกิน 3 คิว']
tests = ''.join(f'<div class="tline" id="t{i}">{E(t)}</div>' for i, t in enumerate(TESTS))
ST = [120, 900, 1680, 2460, 3060]
body.append(seg_open(2) + f'''
  <div class="cam" id="s2cam"><div class="track" id="track">
    <div class="belt"></div>
    <div class="station" id="st0" style="left:{ST[0]}px"><div class="tag butter">1 · แผน</div>
      <div class="st doc"><div class="in"><div class="fn">docs/STATE.md</div>
      <div class="mono"><b>Must never:</b> มีสองคิวซ้อนเวลากัน, จองย้อนหลัง, จองวันจันทร์, จองจนงานเลย 19:00</div>
      <div class="mono"><b>Must always:</b> ยกเลิกคิวแล้วเวลานั้นว่างให้จองใหม่</div></div></div></div>
    <div class="station" id="st1" style="left:{ST[1]}px"><div class="tag lilac">2 · สร้าง</div>
      <div class="st doc"><div class="in"><div class="busy" id="busy">AI กำลังทำงาน</div>
      <div class="mono files">lib/booking.js<br>lib/store.js<br>server.js<br>public/index.html<br>public/app.js<br>public/admin.html<br>test/booking.test.js</div></div></div></div>
    <div class="station" id="st2" style="left:{ST[2]}px"><div class="tag mint">3 · ตรวจ</div>
      <div class="st doc term"><div class="in"><div class="fn">node --test</div>{tests}<div class="tline pass" id="tpass">ℹ pass 17 · fail 0</div></div></div></div>
    <div class="station" id="st3" style="left:{ST[3]}px"><div class="tag pink">4 · ลองผิด</div>
      <div class="st phone"><div class="in shot"><img src="assets/img/m04-phone-error.png" alt=""></div></div></div>
    <div class="station" id="st4" style="left:{ST[4]}px"><div class="tag sky">5 · ดูหน้าจอ</div>
      <div class="st phone" id="ph"><div class="in shot"><img src="assets/img/m05-confirm.png" alt=""></div></div></div>
  </div></div>
</div>''')
T('tl.fromTo("#track",{x:0},{x:-1960,duration:13.4,ease:"power1.inOut"},16.2);')
for k, t in enumerate([16.35, 16.6, 16.85, 21.2, 25.0]):
    in3d(f'"#st{k}"', t, d=1.0, rx=0, ry=-38, y=40, sc=0.9, blur=12)
T('tl.from("#busy",{opacity:0.35,duration:0.5,yoyo:true,repeat:5,ease:"sine.inOut"},19.5);')
for i in range(4):
    T(f'tl.from("#t{i}",{{opacity:0,x:-24,filter:"blur(6px)",duration:0.4,{IN}}},{22.2 + i*0.3:.2f});')
T('tl.from("#tpass",{opacity:0,scale:1.15,duration:0.5,ease:"expo.out"},23.6);')
# hand-over: the camera dives into the phone's confirmation
T('tl.to("#s2cam",{scale:3.2,opacity:0,filter:"blur(10px)",transformOrigin:"1413px 520px",duration:1.0,ease:"expo.in"},29.3);')

# ---- s3: everything is written down ----
DOCS = ['STATE.md', 'DECISIONS.md', 'PRD.md', 'ARCHITECTURE.md']
docs = ''.join(f'<div class="file st butter" id="f{i}" style="top:{180 + i*130}px"><div class="in">docs/{d}</div></div>' for i, d in enumerate(DOCS))
body.append(seg_open(3) + f'''
  <div class="cam" id="s3cam">{docs}
  <div class="sky-obj" id="sun"></div><div class="sky-obj moon" id="moon"></div>
  <div class="opener st" id="opener"><div class="in">
    <div class="orow"><b>ตอนนี้</b> ไม่มีงานค้าง</div>
    <div class="orow"><b>ถัดไป</b> ลองเปิดเว็บจริงบนมือถือ</div>
    <div class="orow"><b>ติดอยู่</b> ไม่มี</div>
    <div class="orow"><b>ค้างไว้</b> ยังไม่มีแจ้งเตือนเจ้าของร้านเมื่อมีคิวใหม่</div></div></div></div>
</div>''')
T('tl.fromTo("#s3cam",{scale:0.82,opacity:0,filter:"blur(12px)"},{scale:1,opacity:1,filter:"blur(0px)",duration:1.0,ease:"expo.out"},29.95);')
T('tl.to("#s3cam",{scale:1.04,duration:3.4,ease:"none"},31.0);')
for i in range(4):
    in3d(f'"#f{i}"', 30.2 + i * 0.18, d=0.9, rx=0, ry=60, y=0, sc=0.8, extra=',x:-260')
T('tl.fromTo("#sun",{opacity:1,y:0},{opacity:0,y:60,duration:0.5,ease:"power2.in"},31.6);')
T('tl.fromTo("#moon",{opacity:0,y:-60},{opacity:1,y:0,duration:0.5,ease:"expo.out"},31.9);')
T('tl.to("#moon",{opacity:0,y:60,duration:0.4,ease:"power2.in"},32.7);')
T('tl.to("#sun",{opacity:1,y:0,duration:0.5,ease:"expo.out"},33.0);')
in3d('"#opener"', 32.2, d=1.0, rx=-34, y=120, sc=0.85)
T('tl.to("#s3cam",{scale:1.7,opacity:0,filter:"blur(18px)",duration:0.7,ease:"expo.in"},34.5);')

# ---- hush: the question, which splits open onto the design scene ----
HUSH = '<div class="hushT"><span class="w"><span>แล้วถ้าให้มัน</span></span> <span class="w"><span>ออกแบบเองล่ะ?</span></span></div>'
body.append(f'''<div id="hush" class="clip hushwrap" data-start="34.8" data-duration="2.6" data-track-index="5">
  <div class="half-p" id="hTop">{HUSH}</div><div class="half-p" id="hBot">{HUSH}</div></div>''')
T('tl.fromTo("#hush",{opacity:0},{opacity:1,duration:0.35,ease:"none"},34.8);')
T('tl.from("#hush .w span",{yPercent:115,duration:0.8,ease:"expo.out",stagger:0.18},35.05);')
T('tl.to("#hTop",{y:-600,duration:1.0,ease:"expo.inOut"},36.45);')
T('tl.to("#hBot",{y:600,duration:1.0,ease:"expo.inOut"},36.45);')

# ---- s4: phenomenal, before and after ----
body.append(seg_open(4) + '''
  <div class="cam" id="s4cam"><div class="split">
    <div class="half left" id="left"><img src="assets/img/store-plain.png" alt=""></div><div class="lbl l" id="lbll">Claude ธรรมดา</div>
    <div class="half right" id="right"><img src="assets/img/store-phen.png" alt=""></div><div class="lbl r" id="lblr">phenomenal</div>
  </div>
  <div class="score st" id="score"><div class="in"><div class="sh">กรรมการ AI ให้คะแนน</div>
    <div class="nums"><span class="b">5.8</span><span class="arr">→</span><span class="g">7.2</span></div>
    <div class="sm">จาก 10 · รอบลดสเกล ยังไม่ถึงเกณฑ์ 8</div></div></div></div>
</div>''')
T('tl.fromTo("#s4cam",{scale:1.06},{scale:1,duration:7,ease:"none"},36.4);')
in3d('"#left"', 36.55, d=1.2, rx=0, ry=34, y=0, sc=0.8, extra=',x:-260')
in3d('"#right"', 37.2, d=1.2, rx=0, ry=-34, y=0, sc=0.8, extra=',x:260')
in3d('["#lbll","#lblr"]', 38.0, d=0.6, rx=0, y=-30, sc=1, blur=6, stagger=0.3)
T('tl.from("#score",{rotateX:-95,y:120,opacity:0,transformOrigin:"50% 100%",duration:1.0,ease:"expo.out"},40.2);')
T('tl.from("#score .g",{scale:1.6,opacity:0,duration:0.6,ease:"expo.out"},40.9);')
# hand-over: the two sites part like doors
T('tl.to("#left",{x:-1300,rotateY:40,filter:"blur(8px)",duration:1.0,ease:"expo.in"},43.3);')
T('tl.to("#right",{x:1300,rotateY:-40,filter:"blur(8px)",duration:1.0,ease:"expo.in"},43.3);')
T('tl.to(["#lbll","#lblr","#score"],{y:-500,opacity:0,duration:0.8,ease:"expo.in"},43.3);')

# ---- s5: our own skills ----
body.append(seg_open(5) + '''
  <div class="cam" id="s5cam"><div class="three">
    <div class="sk st" id="k0"><div class="in"><div class="kn">/mellu:eureka</div><div class="eur">
      <div class="mind">ผู้ช่วย 4 มุมคิด ไม่เห็นกันและกัน</div>
      <div class="pick">1. แสดง "คิวว่างใกล้สุด" บนหน้าแรก<small>3 ใน 4 มุมเสนอตรงกัน</small></div>
      <div class="pick">2. ปุ่มเพิ่มนัดลงปฏิทินมือถือ</div>
      <div class="pick">3. จองอีกครั้งให้น้องตัวเดิม</div></div></div></div>
    <div class="sk st" id="k1"><div class="in"><div class="kn">/mellu:blueprint</div><div class="shot2"><img src="assets/img/blueprint.png" alt=""></div></div></div>
    <div class="sk st" id="k2"><div class="in"><div class="kn">/mellu:montage</div><div class="shot2 tall"><img src="assets/img/montage.jpg" alt=""></div></div></div>
  </div></div>
</div>''')
in3d('["#k0","#k1","#k2"]', 44.1, d=1.1, rx=-50, y=260, sc=0.8, stagger=0.16)
T('tl.from("#k0 .pick",{x:-40,opacity:0,filter:"blur(6px)",duration:0.5,ease:"expo.out",stagger:0.15},45.2);')
T('tl.fromTo("#k1 .shot2 img",{y:0},{y:-60,duration:5,ease:"none"},45);')
T('tl.fromTo("#s5cam",{rotateY:-4},{rotateY:4,duration:5.5,ease:"none"},44);')
# hand-over: the cards fall in on the middle, and the repos burst out of it
T('tl.to(["#k0","#k2"],{x:(i)=>i?-610:610,scale:0.2,opacity:0,filter:"blur(6px)",duration:0.75,ease:"expo.in"},49.3);')
T('tl.to("#k1",{scale:0.2,opacity:0,filter:"blur(6px)",duration:0.75,ease:"expo.in"},49.3);')

# ---- s6: 41 repos, lighter than ECC ----
REPOS = ['Superpowers', 'Feature Dev', 'ponytail', 'caveman', 'graphify', 'Understand-Anything', 'last30days', 'llm-council', 'GSD Core', 'claude-mem', 'Cache Tax', 'motionmaxxing', 'OpenMontage', 'humanizer']
spots = [(120,110),(560,70),(1040,100),(1460,80),(150,300),(640,270),(1180,290),(1560,300),(300,470),(820,450),(1300,470),(110,620),(1500,620),(760,620)]
chips = ''.join(f'<div class="chip" id="c{i}" style="left:{x}px;top:{y}px">{E(r)}</div>' for i, (r, (x, y)) in enumerate(zip(REPOS, spots)))
body.append(seg_open(6) + f'''
  <div class="cam" id="s6cam">{chips}
  <div class="bars st" id="bars"><div class="in"><div class="bt">ภาระต่อเทิร์น (โทเคน)</div>
    <div class="brow"><span>ECC</span><div class="bb ecc" id="becc"></div><em>~25,000</em></div>
    <div class="brow"><span>Mellu.mate</span><div class="bb mm" id="bmm"></div><em>1,827</em></div>
    <div class="bsrc">ไม่ได้วัดผลงานเทียบกัน วัดแค่ภาระ</div></div></div></div>
</div>''')
for i, (x, y) in enumerate(spots):
    T(f'tl.from("#c{i}",{{x:{960 - x - 120},y:{540 - y - 30},scale:0.15,opacity:0,filter:"blur(8px)",duration:1.0,ease:"expo.out"}},{50.0 + i*0.05:.2f});')
T('tl.to(".chip",{y:-26,duration:3,ease:"sine.inOut",stagger:{each:0.08,from:"random"}},51.8);')
T('tl.to(".chip",{opacity:0.32,filter:"blur(2px)",duration:0.6,ease:"power2.out"},52.4);')
in3d('"#bars"', 52.4, d=0.9, rx=-40, y=140, sc=0.85)
T('tl.from("#becc",{scaleX:0,duration:1.0,ease:"expo.out"},53.0);')
T('tl.from("#bmm",{scaleX:0,duration:0.6,ease:"expo.out"},53.6);')
# hand-over: everything drops into the dark of the research scene
T('tl.to([".chip","#bars"],{y:1300,rotation:(i)=>(i%2?1:-1)*(14+i*3),duration:1.0,ease:"power2.in",stagger:{each:0.025,from:"random"}},55.1);')
T('tl.fromTo("#nightfull",{opacity:0},{opacity:1,duration:0.7,ease:"power2.inOut"},55.6);')

# ---- s7: 117 papers become 9 controls ----
cols, cw, ch = 13, 138, 74
paps = ''.join(f'<div class="pap" data-layout-allow-occlusion id="p{i}" style="left:{60 + (i % cols)*(cw+6)}px;top:{70 + (i // cols)*(ch+6)}px">{E(t[:70])}</div>' for i, t in enumerate(P))
CTRL = ['เทสต์อ่อนลง', 'บอกว่าเสร็จทั้งที่ไม่เสร็จ', 'วนไม่จบ', 'ถามก่อน', 'ลืมกฎ', 'แพ็กเกจปลอม', 'คำสั่งดาวน์โหลด', 'ลองสามอย่าง', '“ผู้ใช้บอกว่า”']
glow = [3, 17, 29, 44, 58, 71, 86, 99, 112]
ctrls = ''.join(f'<div class="ctrl" id="r{i}" style="left:{70 + i*200}px">{E(c)}</div>' for i, c in enumerate(CTRL))
body.append(seg_open(7, ' data-layout-allow-occlusion') + f'''
  <div class="cam" id="s7cam">{paps}
  <div class="count" id="cnt" data-layout-allow-overlap><span id="cntn">117</span><small>งานวิจัย</small></div>
  {ctrls}</div>
</div>''')
T('tl.from(".pap",{y:-1100,rotation:(i)=>((i*37)%21)-10,opacity:0,duration:1.0,ease:"expo.out",stagger:{each:0.02,from:"random"}},56.0);')
T('tl.fromTo("#s7cam",{scale:1.08},{scale:1,duration:9,ease:"none"},56);')
T('tl.from("#cnt",{opacity:0,scale:1.3,filter:"blur(12px)",duration:0.8,ease:"expo.out"},57.0);')
T('tl.fromTo("#cntn",{textContent:0},{textContent:117,duration:2.2,ease:"power2.out",snap:{textContent:1}},57.0);')
T('tl.to(".pap",{opacity:0.16,duration:0.5,ease:"power2.out"},59.8);')
T('tl.to("#cnt",{opacity:0,scale:0.9,filter:"blur(10px)",duration:0.5,ease:"power2.in"},60.0);')
for i, g in enumerate(glow):
    T(f'tl.to("#p{g}",{{opacity:1,backgroundColor:"#F9D2B8",color:"#2c2a33",scale:1.15,duration:0.4,ease:"expo.out"}},{60.4 + i*0.1:.2f});')
in3d('".ctrl"', 61.8, d=0.9, rx=-60, y=160, sc=0.8, stagger=0.1)
# hand-over: the controls rush at the camera
T('tl.to(".ctrl",{scale:2.6,y:-200,opacity:0,filter:"blur(14px)",duration:0.8,ease:"expo.in",stagger:{each:0.03,from:"center"}},65.0);')
T('tl.to(".pap",{opacity:0,duration:0.6,ease:"power2.in"},65.2);')

# ---- the pilot's result: a word, then the number lands on the music's hit ----
body.append('<div id="pre" class="clip prewrap" data-start="65.6" data-duration="1.6" data-track-index="5"><div class="hushT"><span class="w"><span>ผลทดลองนำร่อง</span></span></div></div>')
T('tl.from("#pre .w span",{yPercent:115,duration:0.7,ease:"expo.out"},65.75);')
T('tl.to("#pre .w span",{yPercent:-115,duration:0.35,ease:"expo.in"},66.75);')

# ---- s8: 13/13 pilot, and more ----
W = ['บริการครบ', 'เวลาเปิด', 'ปิดวันจันทร์', 'ไม่ย้อนหลัง', 'ไม่ซ้อน', 'ตามระยะเวลา', 'เบอร์โทร', 'ใบยืนยัน', 'จำไว้ได้', 'คิวรายวัน', 'รหัสเจ้าของ', 'ยกเลิกได้', 'มือถือ']
cols8 = ['pink', 'mint', 'butter', 'sky', 'lilac', 'peach']
wpos = [(90 + (i % 7)*250, 90 + (i // 7)*150) for i in range(13)]
wsp = ''.join(f'<div class="wish st {cols8[i % 6]}" id="w{i}" style="left:{x}px;top:{y}px"><div class="in">✓ {E(w)}</div></div>' for i, (w, (x, y)) in enumerate(zip(W, wpos)))
body.append(seg_open(8) + f'''
  <div id="s8shake" class="cam">{wsp}
  <div class="big13" id="b13">13/13<small>ทดลองนำร่อง · ร้านทำเล็บ</small></div>
  <div class="more st" id="more"><div class="in">ยังมีอีก: สกิล 14 · ตัวคุม 20 · เทสต์ 460 · ติดตั้งฟรี</div></div></div>
  <div class="endcard" id="end"><img class="logo" id="logo" src="assets/img/logo.png" alt=""><div class="et" id="et">Mellu.mate</div>
    <div class="qrw" id="qrw"><img src="assets/img/qr.svg" alt=""></div><div class="eu" id="eu">github.com/kotaraa09/mellu-mate</div></div>
</div>''')
body.append('<div id="fl" class="clip flash" data-start="67.0" data-duration="0.6" data-track-index="5"></div>')
T('tl.fromTo("#fl",{opacity:0.85},{opacity:0,duration:0.55,ease:"power2.out"},67.0);')
T('tl.fromTo("#b13",{scale:2.6,opacity:0,filter:"blur(16px)"},{scale:1,opacity:1,filter:"blur(0px)",duration:0.75,ease:"expo.out"},67.0);')
T('tl.fromTo("#s8shake",{x:0},{x:14,duration:0.05,yoyo:true,repeat:5,ease:"none"},67.0);')
for i, (x, y) in enumerate(wpos):
    T(f'tl.from("#w{i}",{{y:-60,rotateX:-60,scale:0.8,opacity:0,filter:"blur(8px)",duration:0.6,{IN}}},{67.35 + i*0.06:.2f});')
in3d('"#more"', 68.5, d=0.8, rx=-40, y=80, sc=0.9)
# hand-over: the thirteen wishes stream into the logo
for i, (x, y) in enumerate(wpos):
    T(f'tl.to("#w{i}",{{x:{560 - x - 115},y:{400 - y - 30},scale:0.1,opacity:0,duration:0.8,ease:"expo.in"}},{69.4 + i*0.025:.3f});')
T('tl.to(["#b13","#more"],{scale:0.8,opacity:0,filter:"blur(10px)",duration:0.6,ease:"expo.in"},69.4);')
T('tl.from("#logo",{scale:0.3,rotation:-12,opacity:0,duration:0.8,ease:"expo.out"},70.1);')
in3d('["#et","#qrw","#eu"]', 70.3, d=0.8, rx=-30, y=60, sc=0.9, stagger=0.12)

nightfull = '<div class="clip nightfull" id="nightfull" data-start="55.6" data-duration="11.4" data-track-index="7"></div>'
cinema = ''

# ---- subtitles, one group per segment ----
subs = ''.join(f'<div id="sub{i}" class="clip sub" data-start="{st + 0.3}" data-duration="{du - 0.5}" data-track-index="1"><span>{E(t)}</span></div>' for i, (_, st, du, t) in enumerate(SEG))
CSS = open('style.css', encoding='utf-8').read()
page = f'''<!doctype html>
<html lang="th">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=1920, height=1080">
<!-- Written by build.py. Edit build.py, not this file. -->
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
{CSS}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">
{nightfull}<div id="stage">{''.join(body)}</div>
{cinema}
<audio id="score" class="clip" src="assets/audio/score.mp3" data-start="0" data-duration="{TOTAL}" data-track-index="6" data-volume="0.9"></audio>
<div id="subs" data-track-kind="captions">{subs}</div>
<div class="src-note">ภาพหน้าจอจริงจากเซสชันร้านปุยฝ้าย 19 ธ.ค. 2026 · ข้อมูลลูกค้าเป็นข้อมูลสมมติ</div>
</div>
<script>
const tl = gsap.timeline({{ paused: true }});
{chr(10).join(tl)}
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
'''
open('index.html', 'w', encoding='utf-8').write(page)
print(f'index.html: {TOTAL}s, {len(SEG)} segments, {len(tl)} tweens')
