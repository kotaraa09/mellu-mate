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
    ('s3', 30, 6, 'ทุกอย่างถูกจดไว้ เปิดวันรุ่งขึ้นก็ทำต่อได้ทันที'),
    ('s4', 36, 8, 'โจทย์เดียวกัน สกิล phenomenal ออกแบบหน้าร้าน แล้วให้กรรมการให้คะแนน'),
    ('s5', 44, 6, 'สกิลที่เราสร้างเอง: ระดมไอเดีย วาดแผนผังแอป และตัดต่อวิดีโอ'),
    ('s6', 50, 6, 'เราศึกษา repo ชั้นนำ 41 ตัว แต่ภาระต่อเทิร์นเบากว่า ECC ราว 13 เท่า'),
    ('s7', 56, 10, 'ตัวคุมทุกตัวมาจากงานวิจัย 117 ฉบับ ว่า AI เขียนโค้ดพลาดตรงไหน'),
    ('s8', 66, 6, 'ทดลองนำร่อง ได้ครบ 13 ข้อ และยังมีอีกเยอะ ติดตั้งฟรี'),
]
TOTAL = 72
tl = []  # GSAP lines, absolute times
def T(line): tl.append(line)

body = []
def seg_open(i):
    sid, st, du, _ = SEG[i]
    return f'<div id="{sid}" class="clip seg" data-start="{st}" data-duration="{du}" data-track-index="0">'

# ---- s0: the one-line request ----
REQ = 'อยากได้เว็บจองคิวร้านอาบน้ำตัดขนน้องหมาน้องแมว "ปุยฝ้าย"'
body.append(seg_open(0) + f'''
  <div class="cam" id="s0cam"><div class="chatbox st"><div class="in"><span class="who">คุณ</span>
    <span class="typed"><span id="s0text">{E(REQ)}</span><span class="caret" id="s0caret"></span></span></div></div></div>
</div>''')
T('tl.fromTo("#s0cam",{scale:1},{scale:1.1,duration:4,ease:"none"},0);')
T('tl.fromTo("#s0text",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:2.6,ease:"steps(44)"},0.4);')
T('tl.fromTo("#s0caret",{x:0},{x:1290,duration:2.6,ease:"steps(44)"},0.4);')

# ---- s1: kickoff asks first (questions and answers from footage/puifai-conversation.md) ----
QA = [
    ('บริการและราคา', 'ร้านมี 4 อย่างค่ะ 350–800 บาท', 'pink', 70, 90),
    ('เวลาเปิด', 'อังคาร–อาทิตย์ 10:00–19:00 ฟายคนเดียว', 'sky', 700, 60),
    ('ลูกค้ากรอกอะไร', 'ชื่อ เบอร์โทร กับชื่อน้อง', 'mint', 1330, 100),
    ('หน้าตาของเว็บ', 'น่ารักสีพาสเทล เข้ากับสติกเกอร์ร้าน', 'butter', 120, 520),
    ('ถ้ามีคนจองตัดหน้า', 'ให้เลือกเวลาอื่น ไม่ต้องกรอกใหม่', 'peach', 760, 560),
    ('หน้าสำหรับเจ้าของร้าน', 'รหัส 4 ตัว ดูคิวรายวัน ยกเลิกได้', 'lilac', 1360, 500),
]
cards = ''.join(f'<div class="qa st {c}" id="q{i}" style="left:{x}px;top:{y}px"><div class="in"><div class="q">{E(q)}</div><div class="a">“{E(a)}”</div></div></div>' for i, (q, a, c, x, y) in enumerate(QA))
body.append(seg_open(1) + f'''
  <div class="cam" id="s1cam">{cards}
  <div class="ready st" id="ready"><div class="in"><div class="rt">Ready?</div>
    <ul><li>บริการ 4 อย่าง พร้อมราคาและเวลา</li><li>ห้าม: คิวซ้อน จองย้อนหลัง จองวันจันทร์</li><li>หน้าเจ้าของร้าน รหัส 4 หลัก</li></ul>
    <div class="btn" id="go">เริ่มสร้างเลย</div></div></div>
  <div class="note st butter" id="note"><div class="in">แผนของร้านปุยฝ้าย</div></div></div>
</div>''')
T('tl.fromTo("#s1cam",{scale:1.04},{scale:1,duration:12,ease:"none"},4);')
for i in range(6):
    T(f'tl.from("#q{i}",{{y:-30,scale:1.04,opacity:0,duration:0.5,ease:"expo.out"}},{4.4 + i*0.55:.2f});')
    T(f'tl.from("#q{i} .a",{{opacity:0,x:-14,duration:0.35,ease:"expo.out"}},{4.75 + i*0.55 + 0.9:.2f});')
T('tl.to(".qa",{opacity:0.25,filter:"blur(3px)",duration:0.5,ease:"power2.out"},10.6);')
T('tl.from("#ready",{y:40,scale:1.04,opacity:0,duration:0.6,ease:"expo.out"},10.8);')
T('tl.to("#go",{scale:0.94,duration:0.12,yoyo:true,repeat:1,ease:"power2.inOut"},13.4);')
T('tl.to(["#ready",".qa"],{scale:0.3,opacity:0,duration:0.6,ease:"expo.in"},14.4);')
T('tl.fromTo("#note",{scale:0.6,opacity:0},{scale:1,opacity:1,duration:0.6,ease:"expo.out"},15.0);')

# ---- s2: the work, as a conveyor of five stations ----
TESTS = ['✔ ยกเลิกแล้วเวลานั้นกลับมาว่าง', '✔ ปฏิเสธ: ย้อนหลัง, วันจันทร์, เลยเวลาปิด', '✔ งานที่เสร็จพอดี 19:00 จองได้', '✔ เบอร์เดียวจองค้างได้ไม่เกิน 3 คิว']
tests = ''.join(f'<div class="tline" id="t{i}">{E(t)}</div>' for i, t in enumerate(TESTS))
body.append(seg_open(2) + f'''
  <div class="track" id="track">
    <div class="belt"></div>
    <div class="station" style="left:120px"><div class="tag butter">1 · แผน</div>
      <div class="st doc"><div class="in"><div class="fn">docs/STATE.md</div>
      <div class="mono"><b>Must never:</b> มีสองคิวซ้อนเวลากัน, จองย้อนหลัง, จองวันจันทร์, จองจนงานเลย 19:00</div>
      <div class="mono"><b>Must always:</b> ยกเลิกคิวแล้วเวลานั้นว่างให้จองใหม่</div></div></div></div>
    <div class="station" style="left:900px"><div class="tag lilac">2 · สร้าง</div>
      <div class="st doc"><div class="in"><div class="busy" id="busy">AI กำลังทำงาน</div>
      <div class="mono files">lib/booking.js<br>lib/store.js<br>server.js<br>public/index.html<br>public/app.js<br>public/admin.html<br>test/booking.test.js</div></div></div></div>
    <div class="station" style="left:1680px"><div class="tag mint">3 · ตรวจ</div>
      <div class="st doc term"><div class="in"><div class="fn">node --test</div>{tests}<div class="tline pass" id="tpass">ℹ pass 17 · fail 0</div></div></div></div>
    <div class="station" style="left:2460px"><div class="tag pink">4 · ลองผิด</div>
      <div class="st phone"><div class="in shot"><img src="assets/img/m04-phone-error.png" alt=""></div></div></div>
    <div class="station" style="left:3060px"><div class="tag sky">5 · ดูหน้าจอ</div>
      <div class="st phone" id="ph"><div class="in shot"><img src="assets/img/m05-confirm.png" alt=""></div></div></div>
  </div>
</div>''')
T('tl.fromTo("#track",{x:0},{x:-1960,duration:13.2,ease:"none"},16.4);')
T('tl.from("#busy",{opacity:0.35,duration:0.5,yoyo:true,repeat:5,ease:"sine.inOut"},19.5);')
for i in range(4):
    T(f'tl.from("#t{i}",{{opacity:0,x:-20,duration:0.3,ease:"expo.out"}},{22.6 + i*0.35:.2f});')
T('tl.from("#tpass",{opacity:0,scale:1.1,duration:0.4,ease:"expo.out"},24.2);')
T('tl.fromTo("#ph",{rotate:-2},{rotate:2,duration:3,ease:"none"},27);')

# ---- s3: everything is written down ----
DOCS = ['STATE.md', 'DECISIONS.md', 'PRD.md', 'ARCHITECTURE.md']
docs = ''.join(f'<div class="file st butter" id="f{i}" style="top:{180 + i*130}px"><div class="in">docs/{d}</div></div>' for i, d in enumerate(DOCS))
body.append(seg_open(3) + f'''
  {docs}
  <div class="sky-obj" id="sun"></div><div class="sky-obj moon" id="moon"></div>
  <div class="opener st" id="opener"><div class="in">
    <div class="orow"><b>ตอนนี้</b> ไม่มีงานค้าง</div>
    <div class="orow"><b>ถัดไป</b> ลองเปิดเว็บจริงบนมือถือ</div>
    <div class="orow"><b>ติดอยู่</b> ไม่มี</div>
    <div class="orow"><b>ค้างไว้</b> ยังไม่มีแจ้งเตือนเจ้าของร้านเมื่อมีคิวใหม่</div></div></div>
</div>''')
for i in range(4):
    T(f'tl.from("#f{i}",{{x:-500,rotate:-8,opacity:0,duration:0.5,ease:"expo.out"}},{30.2 + i*0.25:.2f});')
T('tl.fromTo("#sun",{opacity:1,y:0},{opacity:0,y:60,duration:0.5,ease:"power2.in"},31.8);')
T('tl.fromTo("#moon",{opacity:0,y:-60},{opacity:1,y:0,duration:0.5,ease:"expo.out"},32.1);')
T('tl.to("#moon",{opacity:0,y:60,duration:0.4,ease:"power2.in"},33.0);')
T('tl.to("#sun",{opacity:1,y:0,duration:0.5,ease:"expo.out"},33.3);')
T('tl.from("#opener",{y:40,scale:1.04,opacity:0,duration:0.6,ease:"expo.out"},33.5);')

# ---- s4: phenomenal, before and after ----
body.append(seg_open(4) + '''
  <div class="split">
    <div class="half left" id="left"><img src="assets/img/store-plain.png" alt=""></div><div class="lbl l" id="lbll">Claude ธรรมดา</div>
    <div class="half right" id="right"><img src="assets/img/store-phen.png" alt=""></div><div class="lbl r" id="lblr">phenomenal</div>
  </div>
  <div class="score st" id="score"><div class="in"><div class="sh">กรรมการ AI ให้คะแนน</div>
    <div class="nums"><span class="b">5.8</span><span class="arr">→</span><span class="g">7.2</span></div>
    <div class="sm">จาก 10 · รอบลดสเกล ยังไม่ถึงเกณฑ์ 8</div></div></div>
</div>''')
T('tl.from(["#left","#lbll"],{x:-60,opacity:0,duration:0.6,ease:"expo.out"},37.0);')
T('tl.fromTo("#right",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:1.6,ease:"power3.inOut"},37.4);')
T('tl.from("#lblr",{y:-20,opacity:0,duration:0.4,ease:"expo.out"},38.6);')
T('tl.from("#score",{rotateY:-90,opacity:0,duration:0.7,ease:"expo.out"},40.6);')

# ---- s5: our own skills ----
body.append(seg_open(5) + '''
  <div class="three">
    <div class="sk st" id="k0"><div class="in"><div class="kn">/mellu:eureka</div><div class="eur">
      <div class="mind">ผู้ช่วย 4 มุมคิด ไม่เห็นกันและกัน</div>
      <div class="pick">1. แสดง "คิวว่างใกล้สุด" บนหน้าแรก<small>3 ใน 4 มุมเสนอตรงกัน</small></div>
      <div class="pick">2. ปุ่มเพิ่มนัดลงปฏิทินมือถือ</div>
      <div class="pick">3. จองอีกครั้งให้น้องตัวเดิม</div></div></div></div>
    <div class="sk st" id="k1"><div class="in"><div class="kn">/mellu:blueprint</div><div class="shot2"><img src="assets/img/blueprint.png" alt=""></div></div></div>
    <div class="sk st" id="k2"><div class="in"><div class="kn">/mellu:montage</div><div class="shot2 tall"><img src="assets/img/montage.jpg" alt=""></div></div></div>
  </div>
</div>''')
for i in range(3):
    T(f'tl.from("#k{i}",{{y:60,scale:1.04,opacity:0,duration:0.55,ease:"expo.out"}},{44.2 + i*0.3:.2f});')
T('tl.fromTo("#k1 .shot2 img",{y:0},{y:-60,duration:5,ease:"none"},45);')

# ---- s6: 41 repos, lighter than ECC ----
REPOS = ['Superpowers', 'Feature Dev', 'ponytail', 'caveman', 'graphify', 'Understand-Anything', 'last30days', 'llm-council', 'GSD Core', 'claude-mem', 'Cache Tax', 'motionmaxxing', 'OpenMontage', 'humanizer']
spots = [(120,110),(560,70),(1040,100),(1460,80),(150,300),(640,270),(1180,290),(1560,300),(300,470),(820,450),(1300,470),(110,620),(1500,620),(760,620)]
chips = ''.join(f'<div class="chip" id="c{i}" style="left:{x}px;top:{y}px">{E(r)}</div>' for i, (r, (x, y)) in enumerate(zip(REPOS, spots)))
body.append(seg_open(6) + f'''
  {chips}
  <div class="bars st" id="bars"><div class="in"><div class="bt">ภาระต่อเทิร์น (โทเคน)</div>
    <div class="brow"><span>ECC</span><div class="bb ecc" id="becc"></div><em>~25,000</em></div>
    <div class="brow"><span>Mellu.mate</span><div class="bb mm" id="bmm"></div><em>1,827</em></div>
    <div class="bsrc">ไม่ได้วัดผลงานเทียบกัน วัดแค่ภาระ</div></div></div>
</div>''')
for i in range(len(REPOS)):
    T(f'tl.from("#c{i}",{{x:{-900 if i % 2 else 900},opacity:0,duration:0.55,ease:"expo.out"}},{50.1 + i*0.12:.2f});')
T('tl.to(".chip",{opacity:0.3,duration:0.4,ease:"power2.out"},52.6);')
T('tl.from("#bars",{y:40,opacity:0,duration:0.5,ease:"expo.out"},52.6);')
T('tl.from("#becc",{scaleX:0,duration:0.9,ease:"expo.out"},53.0);')
T('tl.from("#bmm",{scaleX:0,duration:0.5,ease:"expo.out"},53.5);')

# ---- s7: 117 papers become 9 controls ----
cols, cw, ch = 13, 138, 74
paps = ''.join(f'<div class="pap" data-layout-allow-occlusion id="p{i}" style="left:{60 + (i % cols)*(cw+6)}px;top:{70 + (i // cols)*(ch+6)}px">{E(t[:70])}</div>' for i, t in enumerate(P))
CTRL = ['เทสต์อ่อนลง', 'บอกว่าเสร็จทั้งที่ไม่เสร็จ', 'วนไม่จบ', 'ถามก่อน', 'ลืมกฎ', 'แพ็กเกจปลอม', 'คำสั่งดาวน์โหลด', 'ลองสามอย่าง', '“ผู้ใช้บอกว่า”']
glow = [3, 17, 29, 44, 58, 71, 86, 99, 112]
ctrls = ''.join(f'<div class="ctrl" id="r{i}" style="left:{70 + i*200}px">{E(c)}</div>' for i, c in enumerate(CTRL))
body.append(seg_open(7).replace('class="clip seg"', 'class="clip seg" data-layout-allow-occlusion') + f'''
  <div class="night"></div>{paps}
  <div class="count" id="cnt" data-layout-allow-overlap><span id="cntn">117</span><small>งานวิจัย</small></div>
  {ctrls}
</div>''')
T('tl.from(".pap",{y:-1100,opacity:0,duration:0.9,ease:"expo.out",stagger:{each:0.022,from:"random"}},56.1);')
T('tl.from("#cnt",{opacity:0,scale:1.1,duration:0.5,ease:"expo.out"},57.0);')
T('tl.fromTo("#cntn",{textContent:0},{textContent:117,duration:2.2,ease:"power2.out",snap:{textContent:1}},57.0);')
T('tl.to(".pap",{opacity:0.18,duration:0.5,ease:"power2.out"},59.8);')
for i, g in enumerate(glow):
    T(f'tl.to("#p{g}",{{opacity:1,backgroundColor:"#F9D2B8",color:"#2c2a33",scale:1.15,duration:0.4,ease:"expo.out"}},{60.4 + i*0.1:.2f});')
    T(f'tl.from("#r{i}",{{y:120,opacity:0,duration:0.6,ease:"expo.out"}},{62.0 + i*0.12:.2f});')
T('tl.to(["#cnt"],{opacity:0,duration:0.4,ease:"power2.in"},61.6);')

# ---- s8: 13/13 pilot, and more ----
W = ['บริการครบ', 'เวลาเปิด', 'ปิดวันจันทร์', 'ไม่ย้อนหลัง', 'ไม่ซ้อน', 'ตามระยะเวลา', 'เบอร์โทร', 'ใบยืนยัน', 'จำไว้ได้', 'คิวรายวัน', 'รหัสเจ้าของ', 'ยกเลิกได้', 'มือถือ']
cols8 = ['pink', 'mint', 'butter', 'sky', 'lilac', 'peach']
wsp = ''.join(f'<div class="wish st {cols8[i % 6]}" id="w{i}" style="left:{90 + (i % 7)*250}px;top:{90 + (i // 7)*150}px"><div class="in">✓ {E(w)}</div></div>' for i, w in enumerate(W))
body.append(seg_open(8) + f'''
  <div id="s8shake" class="cam">{wsp}
  <div class="big13" id="b13">13/13<small>ทดลองนำร่อง · ร้านทำเล็บ</small></div>
  <div class="more st" id="more"><div class="in">ยังมีอีก: สกิล 14 · ตัวคุม 20 · เทสต์ 460 · ติดตั้งฟรี</div></div></div>
  <div class="endcard" id="end"><img class="logo" src="assets/img/logo.png" alt=""><div class="et">Mellu.mate</div>
    <div class="qrw"><img src="assets/img/qr.svg" alt=""></div><div class="eu">github.com/kotaraa09/mellu-mate</div></div>
</div>''')
for i in range(13):
    T(f'tl.from("#w{i}",{{y:-24,scale:1.04,opacity:0,duration:0.3,ease:"expo.out"}},{67.5 + i*0.08:.2f});')
T('tl.fromTo("#b13",{scale:2.4,opacity:0},{scale:1,opacity:1,duration:0.7,ease:"expo.out"},67.0);')
T('tl.fromTo("#s8shake",{x:0},{x:14,duration:0.05,yoyo:true,repeat:5,ease:"none"},67.0);')
T('tl.from("#more",{x:-300,opacity:0,duration:0.5,ease:"expo.out"},68.7);')
T('tl.to([".wish","#b13","#more"],{opacity:0,y:-30,duration:0.4,ease:"power2.in"},69.6);')
T('tl.from("#end",{y:40,opacity:0,duration:0.6,ease:"expo.out"},70.0);')


CHAP = [(0.2,'บทที่ 1 · คำขอ'),(4.2,'บทที่ 2 · ถามก่อนสร้าง'),(16.2,'บทที่ 3 · สร้างและตรวจ'),(30.2,'บทที่ 4 · จดไว้เสมอ'),
        (36.6,'บทที่ 5 · ออกแบบ'),(44.2,'บทที่ 6 · สกิลของเรา'),(50.2,'บทที่ 7 · ยืนบนไหล่ยักษ์'),(56.2,'บทที่ 8 · งานวิจัย'),(67.2,'ผลลัพธ์')]
ends = [c[0] for c in CHAP[1:]] + [69.5]
chaps = ''.join(f'<div class="clip chap" id="ch{i}" data-start="{st}" data-duration="{ends[i]-st-0.3:.2f}" data-track-index="2">{E(t)}</div>' for i,(st,t) in enumerate(CHAP))
for i,(st,_) in enumerate(CHAP):
    T(f'tl.from("#ch{i}",{{x:-30,opacity:0,duration:0.5,ease:"expo.out"}},{st+0.05:.2f});')
# dips to black on the cuts, flashes on the hits
DIPS = [(15.75,0.5),(29.75,0.5),(43.75,0.5),(49.75,0.5),(55.7,0.6)]
dips = ''.join(f'<div class="clip dip" id="dip{i}" data-start="{a}" data-duration="{d}" data-track-index="3"></div>' for i,(a,d) in enumerate(DIPS))
for i,(a,d) in enumerate(DIPS):
    T(f'tl.fromTo("#dip{i}",{{opacity:0}},{{opacity:1,duration:{d/2},ease:"power2.in",yoyo:true,repeat:1}},{a});')
FL = [(36.9,0.5),(67.0,0.6)]
flashes = ''.join(f'<div class="clip flash" id="fl{i}" data-start="{a}" data-duration="{d}" data-track-index="4"></div>' for i,(a,d) in enumerate(FL))
for i,(a,d) in enumerate(FL):
    T(f'tl.fromTo("#fl{i}",{{opacity:0.9}},{{opacity:0,duration:{d-0.05},ease:"power2.out"}},{a});')
hush = '<div class="clip hush" id="hush" data-start="35.0" data-duration="1.9" data-track-index="3"><div id="hushT">แล้วถ้าให้มันออกแบบเองล่ะ?</div></div>'
T('tl.fromTo("#hushT",{opacity:0,y:20},{opacity:1,y:0,duration:0.6,ease:"expo.out"},35.15);')
T('tl.to("#hushT",{scale:1.06,duration:1.2,ease:"none"},35.7);')
pre = '<div class="clip hush" id="pre" data-start="66.0" data-duration="1.0" data-track-index="3"><div id="preT">ผลทดลองนำร่อง</div></div>'
T('tl.fromTo("#preT",{opacity:0,scale:0.9},{opacity:1,scale:1,duration:0.5,ease:"expo.out"},66.1);')
nightfull = '<div class="clip nightfull" id="nightfull" data-start="56" data-duration="10" data-track-index="7"></div>'
cinema = f'<div class="vignette"></div><div class="lb top"></div><div class="lb bottom"></div>{chaps}{dips}{flashes}{hush}{pre}'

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
