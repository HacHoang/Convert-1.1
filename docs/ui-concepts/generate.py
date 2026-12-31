"""Generate four self-contained SVG concept mockups for the Convert UI."""
from html import escape
from pathlib import Path

OUT = Path(__file__).parent

def svg_start(bg):
    return [f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760"><rect width="1200" height="760" fill="{bg}"/>']

def rect(a, x, y, w, h, fill, rx=0, stroke=None, sw=1):
    edge = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    a.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{edge}/>')

def txt(a, x, y, value, size=16, color='#17202a', weight=400, family='Arial, sans-serif', anchor=None):
    anc = f' text-anchor="{anchor}"' if anchor else ''
    a.append(f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" fill="{color}"{anc}>{escape(value)}</text>')

def line(a, x1, y1, x2, y2, color, sw=1):
    a.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{sw}"/>')

def pill(a, x, y, w, label, fill, fg, stroke=None):
    rect(a,x,y,w,34,fill,9,stroke)
    txt(a,x+15,y+22,label,13,fg,600)

def label(a, num, title, subtitle, dark=False):
    fg = '#f7f9fd' if dark else '#17202a'
    sub = '#aeb9cb' if dark else '#657180'
    txt(a,44,48,f'{num}  /  {title}',26,fg,700)
    txt(a,44,75,subtitle,14,sub)

def save(name, a):
    a.append('</svg>')
    (OUT/name).write_text(''.join(a), encoding='utf-8')

# 01 — professional translation workstation
a=svg_start('#0b1019'); label(a,'01','Studio tối','Tối ưu thao tác dịch, đối chiếu và tra từ trên desktop',True)
rect(a,35,105,1130,620,'#121a27',18, '#2b3546')
rect(a,35,105,190,620,'#101722',18); rect(a,207,105,18,620,'#101722')
txt(a,58,145,'CONVERT',21,'#f3f5f9',700); txt(a,160,145,'1.2',11,'#70d9cf',700)
for y,t in [(208,'Dịch nhanh'),(258,'Dịch hàng loạt'),(308,'Thư viện'),(358,'Từ điển'),(408,'Cài đặt')]:
    if y==208: rect(a,48,y-25,162,40,'#17443f',9)
    rect(a,60,y-12,15,15,'#70d9cf' if y==208 else '#6f7b8e',4)
    txt(a,87,y,t,14,'#e9f8f5' if y==208 else '#a9b5c8',600 if y==208 else 400)
line(a,225,163,1165,163,'#2a3545')
txt(a,255,143,'Dịch nhanh',22,'#f4f6fa',700)
txt(a,255,191,'Bộ truyện / Thiên hạ vô song',13,'#91a4b9')
txt(a,255,226,'Chương 12 · Gặp lại',27,'#f4f6fa',700)
pill(a,854,188,116,'Chế độ: VP','#202c3c','#d8e6ef')
pill(a,979,188,80,'Lưu','#233548','#e1eaf1')
pill(a,1068,188,76,'Xuất','#18a99b','#052823')
rect(a,247,253,379,434,'#182230',12,'#334154'); rect(a,640,253,359,434,'#182230',12,'#334154'); rect(a,1013,253,130,434,'#182230',12,'#334154')
txt(a,266,284,'NGUYÊN VĂN',12,'#9db0c3',700); txt(a,562,284,'1.248 chữ',12,'#718599')
line(a,262,301,611,301,'#334154')
for i,t in enumerate(['夜色渐深，山道上只剩下微弱的灯火。','他停下脚步，回头望向来时的路。','风从林间穿过，带来一阵凉意。','','她的声音忽然从身后响起。']):
    txt(a,267,337+i*42,t,17,'#d2dce9',family='Microsoft YaHei, Arial')
txt(a,659,284,'BẢN DỊCH VIETPHRASE',12,'#7adfd3',700); line(a,655,301,984,301,'#334154')
for i,t in enumerate(['Màn đêm dần buông, trên đường núi','chỉ còn vài ngọn đèn leo lét.','Hắn dừng bước, ngoảnh đầu nhìn lại','con đường mình vừa đi qua.','','Gió lùa qua rừng, mang theo hơi lạnh.']):
    txt(a,662,341+i*43,t,19,'#eef2f6',family='Cambria, serif')
txt(a,1030,284,'TRA TỪ',12,'#9db0c3',700); line(a,1027,301,1129,301,'#334154')
txt(a,1030,341,'山道',21,'#eef2f6',700); txt(a,1030,368,'sơn đạo',13,'#70d9cf'); txt(a,1030,399,'đường núi',13,'#c9d2de')
rect(a,1029,431,99,30,'#233548',7); txt(a,1040,451,'Sửa nghĩa',12,'#dae5ef',600)
rect(a,247,696,896,16,'#101722',7)
save('01-studio-toi.svg',a)

# 02 — paper reader
a=svg_start('#e9e2d3'); label(a,'02','Trang giấy','Ưu tiên trải nghiệm đọc dài, yên tĩnh và ít điều khiển')
rect(a,35,105,1130,620,'#f8f5ec',16,'#d7cdb9')
rect(a,35,105,1130,58,'#efe9dc',16); rect(a,35,148,1130,15,'#efe9dc')
txt(a,63,142,'Convert',23,'#302b24',700,'Cambria, serif'); txt(a,214,140,'Dịch',14,'#7a4a30',700)
for x,t in [(294,'Dịch hàng loạt'),(440,'Thư viện'),(548,'Từ điển')]: txt(a,x,140,t,14,'#686257')
pill(a,1032,117,104,'Lưu chương','#6b4c36','#ffffff')
rect(a,58,187,255,513,'#f1ecdf',8)
txt(a,79,222,'BẢN GỐC',12,'#8c725e',700); line(a,79,239,291,239,'#d5c9b5')
for i,t in enumerate(['夜色渐深，山道上','只剩下微弱的灯火。','','他停下脚步，回头','望向来时的路。','','风从林间穿过。']): txt(a,79,278+i*43,t,17,'#564c42',family='Microsoft YaHei, Arial')
txt(a,80,660,'Thu gọn bản gốc  ‹',13,'#7a4a30',600)
txt(a,374,215,'THIÊN HẠ VÔ SONG   /   CHƯƠNG 12',12,'#9c8067',700)
txt(a,374,275,'Gặp lại nơi đường núi',34,'#352b23',700,'Cambria, serif')
line(a,374,300,1069,300,'#d7cbb8')
for i,t in enumerate(['Màn đêm dần buông, trên đường núi chỉ còn vài ngọn','đèn leo lét. Hắn dừng bước, ngoảnh đầu nhìn lại con','đường mình vừa đi qua.','','Gió lùa qua rừng, mang theo hơi lạnh. Tiếng nàng','bỗng vang lên từ phía sau, quen thuộc đến lạ.']): txt(a,375,349+i*44,t,21,'#40372d',family='Cambria, serif')
rect(a,374,613,699,60,'#eee7d8',8); txt(a,397,650,'‹  Chương trước',15,'#6f5944',600); txt(a,720,650,'12 / 98',14,'#8b7966'); txt(a,936,650,'Chương sau  ›',15,'#6f5944',600)
save('02-trang-giay.svg',a)

# 03 — guided flow
a=svg_start('#edf5f5'); label(a,'03','Luồng rõ ràng','Dẫn người mới từ nhập văn bản đến lưu chương')
rect(a,35,105,1130,620,'#ffffff',18,'#d5e4e3')
rect(a,35,105,1130,62,'#f7fbfb',18); txt(a,63,144,'CONVERT',20,'#154b49',700)
for x,t in [(264,'Dịch nhanh'),(377,'Dịch hàng loạt'),(539,'Thư viện'),(641,'Từ điển')]: txt(a,x,143,t,14,'#0b817b' if x==264 else '#647b79',700 if x==264 else 400)
txt(a,75,222,'Dịch một chương',29,'#183b3a',700); txt(a,75,251,'Ba bước để hoàn thành bản dịch đầu tiên',15,'#5b7472')
for x,n,t,active in [(75,'1','Nhập nội dung',True),(407,'2','Xem bản dịch',False),(739,'3','Lưu vào thư viện',False)]:
    rect(a,x,284,305,53,'#def4f0' if active else '#f4f8f7',9)
    rect(a,x+14,296,29,29,'#07877f' if active else '#c8d8d6',15)
    txt(a,x+29,316,n,14,'#ffffff',700,anchor='middle')
    txt(a,x+57,317,t,15,'#17625e' if active else '#748886',600)
rect(a,75,366,504,277,'#ffffff',12,'#cbdedb'); txt(a,98,402,'Văn bản tiếng Trung',17,'#193c3b',700)
txt(a,98,431,'Dán nội dung hoặc mở tệp TXT',13,'#718784')
rect(a,97,450,460,141,'#f8fbfa',8,'#d5e4e2')
for i,t in enumerate(['夜色渐深，山道上只剩下微弱的灯火。','他停下脚步，回头望向来时的路。','风从林间穿过，带来一阵凉意。']): txt(a,114,484+i*37,t,17,'#566966',family='Microsoft YaHei, Arial')
rect(a,97,603,130,31,'#e9f4f2',7); txt(a,112,624,'Mở tệp TXT',13,'#17625e',600)
rect(a,598,366,526,277,'#f2f8f7',12,'#cbdedb'); txt(a,622,402,'Xem trước bản dịch',17,'#193c3b',700)
txt(a,622,444,'Màn đêm dần buông, trên đường núi chỉ',18,'#294945',family='Cambria, serif')
txt(a,622,476,'còn vài ngọn đèn leo lét. Hắn dừng bước,',18,'#294945',family='Cambria, serif')
txt(a,622,508,'ngoảnh đầu nhìn lại con đường đã đi qua.',18,'#294945',family='Cambria, serif')
line(a,622,547,1097,547,'#d4e4e1'); txt(a,622,579,'Bản dịch tự cập nhật khi bạn nhập',13,'#68817d')
rect(a,929,594,167,36,'#07877f',8); txt(a,946,618,'Lưu chương  →',14,'#ffffff',700)
txt(a,75,682,'Mẹo: có thể chỉnh nghĩa từ bằng cách chọn một cụm trong bản gốc.',13,'#68817d')
save('03-luong-ro-rang.svg',a)

# 04 — modular cards
a=svg_start('#ebeef4'); label(a,'04','Không gian mô-đun','Tổ chức dịch, thư viện và từ điển bằng các thẻ linh hoạt')
rect(a,35,105,1130,620,'#f7f8fb',20,'#d8deea')
rect(a,35,105,76,620,'#252d49',20); rect(a,94,105,17,620,'#252d49')
txt(a,58,144,'C',23,'#ffffff',700)
for y,active in [(217,True),(285,False),(353,False),(421,False)]:
    rect(a,53,y-20,40,40,'#7585ef' if active else '#35405e',10)
    rect(a,66,y-7,14,14,'#ffffff' if active else '#a9b3cf',4)
txt(a,139,155,'Không gian dịch',27,'#243049',700); txt(a,139,182,'Chương đang làm · Gặp lại nơi đường núi',14,'#7c879c')
pill(a,910,127,100,'VP / Hán Việt','#e7eafb','#4355ad'); pill(a,1022,127,112,'Lưu chương','#5368dd','#ffffff')
rect(a,138,216,622,219,'#ffffff',16,'#dce2ed'); rect(a,779,216,354,219,'#273353',16)
txt(a,162,252,'01   Văn bản gốc',15,'#506079',700); txt(a,665,252,'1.248 chữ',12,'#9aa5b6')
for i,t in enumerate(['夜色渐深，山道上只剩下微弱的灯火。','他停下脚步，回头望向来时的路。','风从林间穿过，带来一阵凉意。']): txt(a,162,300+i*37,t,18,'#34425a',family='Microsoft YaHei, Arial')
txt(a,805,252,'TRA TỪ NHANH',13,'#b2bfed',700); txt(a,805,302,'山道',26,'#ffffff',700); txt(a,805,332,'sơn đạo  ·  đường núi',15,'#bac8e9')
rect(a,805,365,130,36,'#465889',8); txt(a,821,389,'Chỉnh nghĩa',13,'#ffffff',600)
rect(a,138,452,622,243,'#ffffff',16,'#dce2ed'); txt(a,162,490,'02   Bản dịch VietPhrase',15,'#506079',700)
for i,t in enumerate(['Màn đêm dần buông, trên đường núi chỉ còn','vài ngọn đèn leo lét. Hắn dừng bước,','ngoảnh đầu nhìn lại con đường mình vừa đi qua.']): txt(a,162,541+i*39,t,20,'#2b354d',family='Cambria, serif')
rect(a,779,452,354,110,'#dfe6ff',16); txt(a,803,490,'DỊCH HÀNG LOẠT',13,'#4a5ba7',700); txt(a,803,526,'3 chương đang chờ',18,'#2b3a68',700)
rect(a,779,578,354,117,'#e5f2ed',16); txt(a,803,615,'THƯ VIỆN',13,'#3a7863',700); txt(a,803,653,'Tiếp tục đọc · Chương 12  →',17,'#225b48',700)
save('04-khong-gian-mo-dun.svg',a)

# 05 — selected direction: reading-first desktop, with optional modules
a=svg_start('#e9e5dc'); label(a,'05','Đọc tập trung · Desktop','Bản dịch là trung tâm; công cụ chỉ xuất hiện khi cần')
rect(a,35,105,1130,620,'#f9f7f1',18,'#d9d2c5')
rect(a,35,105,76,620,'#292f34',18); rect(a,94,105,17,620,'#292f34')
txt(a,58,148,'C',24,'#f9f7f1',700)
rect(a,52,201,42,43,'#bc6c45',10); txt(a,73,229,'D',19,'#ffffff',700,anchor='middle')
rect(a,52,263,42,43,'#42494b',10); txt(a,73,291,'L',19,'#f1eee6',700,anchor='middle')
txt(a,73,652,'⚙',20,'#c0c7c5',400,anchor='middle')
txt(a,135,143,'Dịch nhanh',15,'#8a5137',700)
txt(a,246,143,'Dịch hàng loạt',15,'#6d756f')
txt(a,1027,143,'Mô-đun',15,'#474f4a',700)
rect(a,1110,124,28,27,'#e8e2d6',7); txt(a,1124,144,'＋',18,'#545e55',700,anchor='middle')
line(a,112,163,1165,163,'#e2ddd3')
txt(a,151,207,'THIÊN HẠ VÔ SONG   /   CHƯƠNG 12',12,'#9b755c',700)
txt(a,151,256,'Gặp lại nơi đường núi',31,'#352e28',700,'Cambria, serif')
txt(a,151,292,'Bản dịch VietPhrase',13,'#887f74')
pill(a,905,245,90,'VP ▾','#efe6d8','#79513c')
pill(a,1004,245,125,'Lưu chương','#a45232','#ffffff')
line(a,150,314,1129,314,'#ddd3c4')
for i,t in enumerate(['Màn đêm dần buông. Trên đường núi chỉ còn vài ngọn đèn','leo lét. Hắn dừng bước, ngoảnh đầu nhìn lại con đường','mình vừa đi qua.','','Gió lùa qua rừng, mang theo hơi lạnh. Tiếng nàng bỗng','vang lên từ phía sau, quen thuộc đến lạ.']):
    txt(a,171,374+i*43,t,22,'#39312b',family='Cambria, serif')
rect(a,151,647,978,51,'#f0eadf',9)
txt(a,173,679,'‹   Chương trước',14,'#805b45',600)
txt(a,652,679,'12 / 98',13,'#958777',anchor='middle')
txt(a,1002,679,'Chương sau   ›',14,'#805b45',600)
rect(a,942,179,185,43,'#f1ece3',9,'#ded5c9')
txt(a,959,206,'▣  Bản gốc',13,'#574e44',600)
txt(a,1050,206,'Ẩn  ▾',12,'#9b7963',600)
save('05-doc-tap-trung-desktop.svg',a)

# 06 — mobile: default reading view and optional module sheet
a=['<svg xmlns="http://www.w3.org/2000/svg" width="920" height="930" viewBox="0 0 920 930"><rect width="920" height="930" fill="#e9e5dc"/>']
txt(a,35,47,'06  /  Đọc tập trung · Mobile',25,'#302c28',700)
txt(a,35,74,'Mặc định đọc toàn màn hình; mở mô-đun bằng một lần chạm',14,'#756e63')

def phone_shell(x, subtitle):
    rect(a,x,108,390,795,'#f9f7f1',27,'#bfb9ad',2)
    rect(a,x+134,119,122,20,'#292f34',10)
    txt(a,x+25,164,'9:41',13,'#363b37',700)
    txt(a,x+353,164,'●●●',10,'#363b37',700,anchor='end')
    txt(a,x+25,202,'Dịch nhanh',16,'#8a5137',700)
    txt(a,x+153,202,'Hàng loạt',14,'#777066')
    txt(a,x+365,202,'Mô-đun',13,'#514c44',700,anchor='end')
    line(a,x+20,220,x+370,220,'#e0d9cd')
    txt(a,x+25,255,'CHƯƠNG 12  /  THIÊN HẠ VÔ SONG',11,'#a17a5d',700)
    txt(a,x+25,295,'Gặp lại nơi',27,'#352e28',700,'Cambria, serif')
    txt(a,x+25,325,'đường núi',27,'#352e28',700,'Cambria, serif')
    line(a,x+25,346,x+365,346,'#dfd4c3')
    for i,t in enumerate(['Màn đêm dần buông, trên đường','núi chỉ còn vài ngọn đèn leo lét.','Hắn dừng bước, ngoảnh đầu','nhìn lại con đường mình vừa đi','','qua. Gió lùa qua rừng, mang','theo hơi lạnh. Tiếng nàng','bỗng vang lên từ phía sau.']):
        txt(a,x+25,387+i*39,t,18,'#39312b',family='Cambria, serif')
    rect(a,x+18,817,354,64,'#f1eadf',13)
    txt(a,x+48,855,'‹',26,'#8b5f45',700)
    txt(a,x+195,852,'12 / 98',13,'#8a8174',anchor='middle')
    txt(a,x+338,855,'›',26,'#8b5f45',700,anchor='end')

phone_shell(35,'Mặc định')
phone_shell(495,'Mô-đun')
a.append('<rect x="495" y="220" width="390" height="597" fill="#211f1d" opacity="0.31"/>')
rect(a,495,396,390,421,'#f9f7f1',24)
txt(a,520,433,'Mô-đun hiển thị',19,'#35302a',700)
txt(a,857,433,'×',25,'#6d6458',400,anchor='end')
txt(a,520,460,'Bật khi cần, ẩn để tập trung đọc.',13,'#82786b')
for y,t,desc,on in [(500,'Bản gốc','Đối chiếu tiếng Trung',False),(561,'Tra từ nhanh','Xem và sửa nghĩa',False),(622,'Từ điển','Quản lý mục từ',False),(683,'Thư viện','Truy cập sách đã lưu',False),(744,'Cài đặt đọc','Chữ, dòng và màu nền',True)]:
    line(a,520,y-18,860,y-18,'#e7dfd2')
    txt(a,520,y+3,t,15,'#403a33',700)
    txt(a,520,y+24,desc,12,'#8c8275')
    rect(a,815,y-11,44,25,'#aa6545' if on else '#d9d2c7',13)
    rect(a,836 if on else 817,y-9,21,21,'#ffffff',11)
save('06-doc-tap-trung-mobile.svg',a)
