// 东林印记（打卡点）、NPC 与漫步路线 —— 全部坐标为地图坐标（x=东，y=北，单位米）

export const STAMPS = [
  {
    id: 'main', order: 1, numeral: '壹', title: '主楼', en: 'MAIN BUILDING', zone: '主楼前广场',
    x: -19, y: -39, radius: 5.4, accent: '#c9a15a',
    tags: ['1956', '东林地标', '苏式建筑'],
    prompt: '打卡 · 主楼',
    cardTitle: '主楼',
    cardSub: '一座与东林共同生长了七十余年的建筑',
    body: '1955年5月1日，主楼破土动工；1956年落成启用，见证了学校从东北林学院到东北林业大学的岁月。它以莫斯科大学主楼为风格原型：米黄色石材立面、对称展开的双翼、层层收分的中央塔楼与高耸尖顶，在哈尔滨的晴空下显得庄重而温暖。\n\n今天的主楼承担着常规教室、阶梯教室与专业实验室等教学任务，也是每一届东林人合影里绕不开的背景。',
    fact: '主楼的设计语言是典型的“苏式”对称构图：中轴塔楼统领两翼，站在喷泉与草坪中轴线上看过去，整座建筑像一枚被展开的徽章。',
    wayfinding: '从校园中轴线的喷泉旁向北，穿过草坪即可抵达主楼正门。',
  },
  {
    id: 'motto', order: 2, numeral: '贰', title: '校训石', en: 'MOTTO STONE', zone: '主楼西侧草坪',
    x: -188, y: -122, radius: 5.2, accent: '#b58c55',
    tags: ['学参天地', '德合自然', '校园西路'],
    prompt: '打卡 · 校训石',
    cardTitle: '校训石',
    cardSub: '学参天地，德合自然',
    body: '校训石立在校园西路旁、学校西侧门进门处。一块两米高的厚石上，镌刻着“学参天地，德合自然”八个大字，2006年6月由时任国务委员陈至立考察学校时题写。\n\n“学参天地”取意《中庸》，说的是治学要探究天地间的规律，参与天地化育不息的过程；“德合自然”取意《老子》，讲的是德行要合乎自然，实现人与自然、人与社会的和谐相处。',
    fact: '这八个字既是一所林业大学的治学态度，也是东林人代代相传的处世尺度。',
    wayfinding: '在主楼前草坪的西南角，沿校园西路向西南步行一小段，就能看到草坪边上的校训石。',
  },
  {
    id: 'library', order: 3, numeral: '叁', title: '图书馆', en: 'LIBRARY', zone: '图书馆前广场',
    x: -308, y: -270, radius: 5.4, accent: '#b8864f',
    tags: ['A/B 两楼', '41765㎡', 'FAO 指定收藏馆'],
    prompt: '打卡 · 图书馆',
    cardTitle: '图书馆',
    cardSub: '书海涛涛，时光在这里停驻',
    body: '图书馆坐落在校园中部，由相互连通的 A、B 两栋楼组成，馆舍面积 41765 平方米，阅览座位约 5500 个。A 楼以图书借阅与文献服务为主：一层有古籍阅览室和东林文库，二至四层是流通阅览区，五层设多媒体阅览区；B 楼则更侧重自主学习。\n\n这里是我国林业文献信息收藏最完整的图书馆之一，也是联合国粮农组织（FAO）出版物的指定收藏馆。',
    fact: 'A 楼的采光中庭、宽大的入口台阶与两座厚实的门柱，是东林图书馆最上镜的角度；傍晚灯亮起时尤其好看。',
    wayfinding: '从主楼前草坪沿校园西路向西南，经过丹青楼后继续前行，图书馆就在道路西侧。',
  },
  {
    id: 'danqing', order: 4, numeral: '肆', title: '丹青楼', en: 'DANQING BUILDING', zone: '丹青楼前',
    x: -315, y: -83, radius: 5.4, accent: '#b9773f',
    tags: ['第二教学楼', '智慧教室', '把国土绘成丹青'],
    prompt: '打卡 · 丹青楼',
    cardTitle: '丹青楼',
    cardSub: '把国土绘成丹青',
    body: '丹青楼是东林的核心教学楼，也是许多东林人课表上出现频率最高的名字。它汇集了阶梯教室、多媒体录播教室与沉浸式智慧教室，四楼还设置了面向同学开放的学习角；大厅电子屏会实时显示各教室的占用情况，没课的空教室可供自主自习。\n\n“丹青”二字，取自“把国土绘成丹青”——以山河为卷，以青春作笔，是这所林业院校独有的浪漫。',
    fact: '丹青楼与锦绣楼的名字是一对：一栋“绘成丹青”，一栋“妆成锦绣”，合起来正好是东林人献给祖国山河的祝愿。',
    wayfinding: '沿校园西路向西南，在图书馆之前就能看到丹青楼长方形的米色立面与深灰色大屋顶。',
  },
  {
    id: 'jinxiu', order: 5, numeral: '伍', title: '锦绣楼', en: 'JINXIU BUILDING', zone: '锦绣楼前',
    x: -228, y: 97, radius: 5.2, accent: '#c08b48',
    tags: ['第一教学楼', '公共基础课', '替山河妆成锦绣'],
    prompt: '打卡 · 锦绣楼',
    cardTitle: '锦绣楼',
    cardSub: '替山河妆成锦绣',
    body: '锦绣楼是学校的第一教学楼，与丹青楼相邻，承担着大量公共基础课与通识选修课的教学任务。楼内多配置可移动组合桌椅，既支持大班授课，也方便小组研讨；楼层两端的大型阶梯教室可以容纳百人规模的课程与讲座。\n\n“替山河妆成锦绣”，与“把国土绘成丹青”遥相呼应。下课铃响，抱着课本的学生从门廊涌出，是这里最日常的风景。',
    fact: '锦绣楼在 2012 年建校 60 周年时由“第一教学楼”更名为“锦绣楼”，从此东林有了一对诗意满满的教学楼。',
    wayfinding: '从主楼前草坪向西北方向走，穿过林荫，在校园西北侧找到那栋带灰色四坡屋顶的米色长楼。',
  },
  {
    id: 'stadium', order: 6, numeral: '陆', title: '体育场', en: 'STADIUM & TRACK', zone: '体育场',
    x: -68, y: -300, radius: 6.4, accent: '#a85a3d',
    tags: ['标准田径场', '夜跑', '草坪音乐节'],
    prompt: '打卡 · 体育场',
    cardTitle: '体育场',
    cardSub: '晚风、跑道与不肯停下的脚步',
    body: '标准田径场与足球场位于校园中央偏南，是东林人晨跑、夜跑、散步与踢球的核心场地。红色塑胶跑道围着一片平整开阔的草坪，傍晚时分，跑道上总有人戴着耳机一圈一圈地刷里程。\n\n这里也承接校运会与大型校园活动。每逢草坪音乐节，开阔的中央草坪就化作露天舞台，晚风、灯光与合唱一起填满整个体育场。',
    fact: '体育场周围还分布着篮球场、网球场、排球场与太极广场——想运动，东林人从不缺场地。',
    wayfinding: '从主楼前草坪一路向南，穿过林荫道，看到红色跑道和绿色球场就到了。',
  },
  {
    id: 'zhiyuan', order: 7, numeral: '柒', title: '知园', en: 'ZHIYUAN GARDEN', zone: '知园',
    x: 2, y: -310, radius: 5.6, accent: '#7d8c54',
    tags: ['晨读', '林间小径', '校园氧吧'],
    prompt: '打卡 · 知园',
    cardTitle: '知园',
    cardSub: '树木环绕，小径通幽',
    body: '知园位于校园中部，是一片被树木温柔包围的园子。悠长的小径在红松、白桦与枫树之间穿行，清晨有同学在这里背单词、读课文，午后则适合什么都不做，只听风吹过树梢。\n\n初秋的知园是一年里颜色最丰富的时刻：松针的深绿、白桦的金黄与枫叶的橙红层层叠叠，像打翻了的调色盘。',
    fact: '知园是校园里难得的“安静角落”。如果逛累了，不妨在这里的长椅上坐一会儿。',
    wayfinding: '体育场以东、校园东路以西，有一片树木最密的小园子，沿着林间小径走进去就是知园。',
  },
  {
    id: 'museum', order: 8, numeral: '捌', title: '森林博物馆', en: 'FOREST MUSEUM', zone: '文博楼 · 森林博物馆',
    x: -543, y: -611, radius: 5.8, accent: '#9a7a45',
    tags: ['国内首座', '森林专题', '国家二级博物馆'],
    prompt: '打卡 · 森林博物馆',
    cardTitle: '中国（哈尔滨）森林博物馆',
    cardSub: '在一栋楼里，走过一片森林的一亿年',
    body: '中国（哈尔滨）森林博物馆坐落在文博楼，2013年6月9日试运行，是国内首座以森林为主题的专题类博物馆，展陈面积约 11000 平方米，现为国家二级博物馆。\n\n馆藏以中国现有林型为基石，收藏了硅化木、古鱼化石、华南虎标本、大熊猫标本以及红松、巨龙竹等珍稀动植物标本。展馆以“森林与自然界、森林与人类、美丽森林与生态文明”为线索，把森林的起源、演替与人类的依存关系娓娓道来。',
    fact: '博物馆免费预约开放（开放安排以馆方最新公告为准）。从老校区经知行桥向南，穿过林荫道就能看到刻着馆名的石材立面。',
    wayfinding: '沿校园西路一直向南，过红房子后经知行桥前往南校区，博物馆就在文博楼。',
  },
];

export const NPCS = [
  {
    id: 'zhou', name: '周老师', role: '退休教师 · 林学', x: -47, y: -24, facing: 1.9,
    outfit: { jacket: 0x6b5a48, pants: 0x2f3138, shoes: 0x1c1b1a, skin: 0xe3b998, hair: 0xb9b4ac, backpack: null, longHair: false, scarf: 0x7c3b30 },
    lines: [
      '同学，第一次来东林吧？先别急着赶路，抬头看看主楼。',
      '1955年挖下第一锹土，1956年启用。它快七十岁了，可你看这米黄色的墙、这层层收高的塔楼，还是那么精神。',
      '往前走到喷泉，再往西南的草坪边找找校训石——“学参天地，德合自然”。做学问和做人，都在里头了。',
    ],
  },
  {
    id: 'lin', name: '林同学', role: '图书馆常客 · 大三', x: -294, y: -250, facing: 0.6,
    outfit: { jacket: 0x35585c, pants: 0x2c3543, shoes: 0xe7e2d8, skin: 0xefc6a4, hair: 0x2a211c, backpack: 0x8b6b4b, longHair: true },
    lines: [
      '嘘——图书馆里要小声一点。不过外面广场上没关系。',
      'A 楼主要是借阅和文献服务，一层有古籍阅览室；想安静自习的话，B 楼更合适，座位多、开放时间也长。',
      '要是查林业文献，来这儿就对了。我们馆的林业文献收藏，在国内是最完整的之一。',
    ],
  },
  {
    id: 'suran', name: '苏然', role: '夜跑社 · 大二', x: -42, y: -290, facing: 2.6,
    outfit: { jacket: 0xb24a3c, pants: 0x1d232c, shoes: 0xdadada, skin: 0xe6b896, hair: 0x201914, backpack: null, longHair: false, shorts: true },
    lines: [
      '刚跑完五公里，风一吹，整个人都清醒了。',
      '体育场傍晚最热闹：夜跑的、散步的、踢球的，还有在旁边球场打球的。周末赶上草坪音乐节，整片草坪都是歌声。',
      '你要是跑累了，往东走一点就是知园。林子里安静，长椅也多。',
    ],
  },
  {
    id: 'xiaohe', name: '小禾', role: '晨读学生 · 文法学院', x: 15, y: -322, facing: -0.4,
    outfit: { jacket: 0xd4c29c, pants: 0x4a5a6b, shoes: 0x59463a, skin: 0xf0c8a8, hair: 0x3a2a20, backpack: 0x3f5b55, longHair: true, scarf: 0x8b3b2e },
    lines: [
      '你也是来知园背书的吗？这里早上空气特别好，鸟叫声比闹钟温柔多了。',
      '我每天早晨都来。春天看树发芽，夏天听叶子响，秋天最好看——红松还是绿的，白桦和枫树却全黄了、红了。',
      '别急着打卡，沿着小径慢慢走一圈吧。树会记得你来过。',
    ],
  },
  {
    id: 'aze', name: '阿泽', role: '森林博物馆志愿者', x: -527, y: -590, facing: -2.2,
    outfit: { jacket: 0x2f5b45, pants: 0x30343a, shoes: 0x222222, skin: 0xe8bf9f, hair: 0x231c18, backpack: null, longHair: false, badge: true },
    lines: [
      '欢迎来到中国（哈尔滨）森林博物馆！我们是国内第一座以森林为主题的专题博物馆。',
      '馆里有上亿年的硅化木、古鱼化石，也有华南虎和大熊猫的标本。从森林的起源到演替，再到森林与人类的关系，一圈走下来要好一会儿。',
      '开放安排以馆方公告为准，记得提前预约。要是对林业感兴趣，这里值得你专门留出半天。',
    ],
  },
  {
    id: 'chen', name: '陈同学', role: '赶课的大三学生', x: -298, y: -64, facing: 2.0,
    outfit: { jacket: 0x4a5264, pants: 0x474038, shoes: 0xf0ece3, skin: 0xe6b998, hair: 0x1c1815, backpack: 0x2b2b30, longHair: false },
    lines: [
      '丹青楼！我大学一半的课都在这儿上的。四楼还有个学习角，没课的时候我常去。',
      '你看大厅那块电子屏，哪个教室空着一目了然。只要没课，空教室都可以进去自习。',
      '名字的来历？ “把国土绘成丹青”嘛。旁边那栋锦绣楼是“替山河妆成锦绣”，两栋楼凑成一对。',
    ],
  },
  {
    id: 'xu', name: '许学姐', role: '俭德园常客 · 大四', x: 156, y: -195, facing: 0.4,
    outfit: { jacket: 0x8f6a50, pants: 0x2d3340, shoes: 0xd9d2c5, skin: 0xeec5a5, hair: 0x2c211b, backpack: 0x5c7a64, longHair: true },
    lines: [
      '找吃的？来俭德园就对了，我们东林人的“老食堂”。',
      '一楼 renovated 之后多了好多窗口，各地口味都有。要是想换换口味，专家公寓那边还有烧烤和小店。',
      '吃饱了可以往西散步，红房子就在知行桥附近。秋天树叶一黄，那一带特别出片。',
    ],
  },
  // ---------- 室内人物：丹青楼 201–204 四位学科老师 ----------
  {
    id: 'li', name: '李老师', role: '计算机与人工智能学院 · 201 计算机教室', x: -348.62, y: -103.61, facing: 2.68, subject: 'cs',
    outfit: { jacket: 0x2f4a5e, pants: 0x2a2f38, shoes: 0x1d1d1f, skin: 0xe6bd9c, hair: 0x24201c, backpack: null, longHair: false, glasses: true, badge: true },
    lines: [
      '欢迎来到 201 计算机教室。找个机位坐下吧——当然，站着听也行。',
      '这学期讲数据结构与算法：链表、栈、队列、二叉树，还有排序。黑板上那棵二叉树，中序遍历是什么？D B E A C F，想出来了吗？',
      '写代码最怕的不是报错，是“我觉得它应该对”。报错至少还告诉你哪一行错了。',
      '上机课在周二晚上，算法竞赛训练在周四。感兴趣的话，随时来蹭课。',
    ],
  },
  {
    id: 'wang', name: '王老师', role: '生命科学学院 · 202 生物研讨室', x: -345.3, y: -108.17, facing: 2.68, subject: 'bio',
    outfit: { jacket: 0xe8e4d8, pants: 0x4c5a52, shoes: 0x3a342e, skin: 0xe9c2a2, hair: 0x2c241f, backpack: null, longHair: true, glasses: true },
    lines: [
      '小心别碰桌上的显微镜——刚调好焦，正看着洋葱表皮细胞呢。',
      '生物这门课，一半在书本里，一半在显微镜下。你看这个培养皿，绿色的是培养的藻类。',
      '202 是研讨室，我们常在这里小组讨论：校园里有多少种树？知园里那块样地，我们数过三十多种。',
      '北墙那排标本罐里泡着植物与昆虫标本，别怕，它们已经“退休”很久了。',
    ],
  },
  {
    id: 'zhao', name: '赵老师', role: '化学化工与资源利用学院 · 203 化学教室', x: -321.17, y: -41.99, facing: -0.46, subject: 'chem',
    outfit: { jacket: 0xf0efe9, pants: 0x343a45, shoes: 0x26262a, skin: 0xe4b998, hair: 0x1f1a16, backpack: null, longHair: false, glasses: true, badge: true },
    lines: [
      '同学，进实验室先看一眼墙上的安全守则：实验服、护目镜，一个都不能少。',
      '黑板上写的是合成氨：N₂ + 3H₂ ⇌ 2NH₃，ΔH = −92.4 kJ·mol⁻¹。猜猜降温对平衡有什么影响？',
      '演示台上有烧杯、锥形瓶和试剂瓶，颜色好看，但可不是饮料。',
      '东墙那张元素周期表，背不下来没关系——先记住“氢氦锂铍硼”。',
    ],
  },
  {
    id: 'sun', name: '孙老师', role: '理学院 · 204 物理阶梯教室', x: -312.75, y: -46.17, facing: -0.46, subject: 'physics',
    outfit: { jacket: 0x4a5568, pants: 0x2b303a, shoes: 0x1f1f22, skin: 0xecc4a4, hair: 0x3a332c, backpack: null, longHair: false, glasses: true },
    lines: [
      '204 是阶梯教室，能坐一百二十人，物理课人多的时候过道都站满。',
      '屏幕上是牛顿运动定律。记住：力不是维持运动的原因，是改变运动状态的原因。',
      '前面演示台上是斜面小车装置，a = g(sinθ − μcosθ)。看起来简单，考试时不少人把摩擦力方向画反。',
      '学物理有个笨办法：每次写完公式，都问一句“这个量的单位对吗”。',
    ],
  },
  {
    id: 'chenMath', name: '陈老师', role: '理学院 · 锦绣楼 101 数学教室', x: -259.82, y: 76.37, facing: 2.70, subject: 'math',
    outfit: { jacket: 0x6b4f3a, pants: 0x33383f, shoes: 0x2a2622, skin: 0xe8c09f, hair: 0x4a4038, backpack: null, longHair: true, glasses: true },
    lines: [
      '101 是数学教室。别被黑板上的积分吓到，高数其实是一门“把变化说清楚”的语言。',
      '这学期讲函数、极限、导数与积分，后面还有线性代数的矩阵和特征值。',
      '给你留道小题：1 + 1/2 + 1/4 + 1/8 + … 等于几？答案是 2——这就是极限。',
      '锦绣楼承担着全校的公共基础课。数学学好了，物理、化学、计算机都会轻松很多。',
    ],
  },
  // ---------- 其他室内人物：图书馆、俭德园、森林博物馆 ----------
  {
    id: 'zhouAyi', name: '周阿姨', role: '图书馆 · 借还书处', x: -329.28, y: -267.19, facing: 1.12,
    outfit: { jacket: 0x7a3b2e, pants: 0x2e3038, shoes: 0x222222, skin: 0xe9c1a0, hair: 0x3b3530, backpack: null, longHair: true, badge: true },
    lines: [
      '借书、还书都在这儿。记得带校园卡，超期可是要罚的——罚你多来几趟图书馆。',
      '一层西边是阅览区，摆着八张大桌子；后墙一排书架，林业文献是我们的镇馆之宝。',
      '想查书就先去 OPAC 检索台，输入书名或作者，馆藏位置一目了然。',
      '嘘——说话小声点。不过你要是问路，我悄悄告诉你。',
    ],
  },
  {
    id: 'liuAyi', name: '刘阿姨', role: '俭德园 · 一楼窗口', x: 168.97, y: -153.58, facing: -0.46,
    outfit: { jacket: 0xf1ece0, pants: 0x3a3f47, shoes: 0x2a2a2a, skin: 0xe8bf9e, hair: 0x2a2420, backpack: null, longHair: false, scarf: 0x8f3b2e },
    lines: [
      '同学，吃饭啦？今天红烧肉和宫保鸡丁都刚出锅！',
      '一楼六个窗口：大众快餐、面食、麻辣香锅、铁板盖饭、粥饼早餐，还有饮品水果。',
      '米饭免费加，但可别剩饭——“光盘行动”，阿姨可盯着你呢。',
      '吃完记得把餐盘送到门边回收处，下一位同学还等着座位呢。',
    ],
  },
  {
    id: 'linxi', name: '林溪', role: '森林博物馆 · 讲解员', x: -571.75, y: -612.26, facing: 1.04,
    outfit: { jacket: 0x24483b, pants: 0x2c3038, shoes: 0x1f1f1f, skin: 0xedc6a6, hair: 0x2b221c, backpack: null, longHair: true, badge: true, scarf: 0xc9a050 },
    lines: [
      '欢迎！这里是中国（哈尔滨）森林博物馆，国内首座以森林为主题的专题博物馆。',
      '大厅中央这根横卧的硅化木，来自上亿年前——树被埋进地下，木质被二氧化硅慢慢替换，年轮还清清楚楚。',
      '往里走是古鱼化石、华南虎和大熊猫标本，还有红松和巨龙竹。想听讲解的话，在服务台登记就行。',
      '广场上那几尊铜鹿看到了吗？它们算是博物馆的“门面担当”。',
    ],
  },
  // ---------- 室外新人物：校门、丹青楼前、锦绣楼前 ----------
  {
    id: 'zhang', name: '张师傅', role: '校门 · 门卫', x: -22, y: 107.5, facing: 3.14,
    outfit: { jacket: 0x2b3a4a, pants: 0x22262e, shoes: 0x141414, skin: 0xdfb493, hair: 0x55504a, backpack: null, longHair: false, badge: true },
    lines: [
      '同学，回来啦？校门晚上会关，别玩太晚。',
      '往里走直行就是主楼前广场，喷泉那边正对着主楼，拍照最好看。',
      '东林校园大得很，从校门走到文博楼得走好一阵子。迷路了就看看路口的指路牌。',
      '最近总有人在校门口找“东林印记”，你也在集那个吧？',
    ],
  },
  {
    id: 'wu', name: '吴同学', role: '摄影社 · 大三', x: -294, y: -95, facing: -2.07,
    outfit: { jacket: 0x394b5a, pants: 0x2d323a, shoes: 0xe3ded3, skin: 0xe9c1a0, hair: 0x201a16, backpack: 0x3b3b40, longHair: false },
    lines: [
      '别动别动——这个角度，丹青楼的十层立面配上“把国土绘成丹青”的红幅，绝了。',
      '傍晚来拍最好，夕阳打在米黄色外墙上，中央那面通高玻璃中庭会反出一层暖光。',
      '锦绣楼顶上那个圆形玻璃厅也很上镜，还有文博楼前面的铜鹿。',
      '不过拍照归拍照，可别为了机位踩进花坛里，会被门卫张师傅说的。',
    ],
  },
  {
    id: 'cheng', name: '程同学', role: '物理实验课代表 · 大二', x: -234.4, y: 88.35, facing: 0.74,
    outfit: { jacket: 0x4e6b58, pants: 0x3a3f48, shoes: 0xf0ebe1, skin: 0xe5bc9a, hair: 0x2a221d, backpack: 0x8a5a3b, longHair: false, glasses: true },
    lines: [
      '刚做完物理实验出来，透镜成像那组数据调了半天。',
      '东林的公共基础课基本都在锦绣楼和丹青楼：数学在锦绣 101，物理在丹青 204，化学在 203，计算机在 201。',
      '你要是四门课的老师都聊过一遍，那就算把东林的理科楼逛明白了。',
      '对了，204 那台斜面小车挺好玩，老师讲牛顿第二定律时就在上面推。',
    ],
  },
];

// ambient walkers (ping-pong along routes by default, or loop when loop:true)
export const WALKERS = [
  {
    id: 'w1', name: '同学', mode: 'walk', speed: 1.35, loop: false,
    route: [[-160, -46], [-120, -38], [-72, -29], [-20, -19], [7, -69], [30, -120]],
    outfit: { jacket: 0x4f6f8a, pants: 0x2b3038, shoes: 0xe8e2d7, skin: 0xe8be9d, hair: 0x1f1916, backpack: 0x8a5a3b, longHair: false },
    startFrac: 0.35,
  },
  {
    id: 'w2', name: '同学', mode: 'walk', speed: 1.25, loop: false,
    route: [[-88, 122], [-148, 5], [-174, -48], [-200, -104], [-222, -144]],
    outfit: { jacket: 0xc9b28f, pants: 0x3b4654, shoes: 0x4b3b2f, skin: 0xf0c9aa, hair: 0x33241b, backpack: 0x2e4a52, longHair: true },
    startFrac: 0.55,
  },
  {
    id: 'w3', name: '同学', mode: 'walk', speed: 1.3, loop: false,
    route: [[-92, 118], [-24, 86], [68, 42], [130, 11], [104, -46], [74, -101], [48, -154]],
    outfit: { jacket: 0x3d5f4f, pants: 0x262c35, shoes: 0xf1ede4, skin: 0xe4b694, hair: 0x1b1613, backpack: 0x6d4d3a, longHair: false },
    startFrac: 0.2,
  },
  {
    id: 'w4', name: '同学', mode: 'walk', speed: 1.15, loop: true,
    route: [[-2, -276], [22, -312], [14, -352], [-22, -372], [-46, -330], [-30, -288]],
    outfit: { jacket: 0xb86a55, pants: 0x364150, shoes: 0xefe9dd, skin: 0xecc2a2, hair: 0x2c2019, backpack: 0xd8c9a8, longHair: true },
    startFrac: 0.15,
  },
  {
    id: 'w5', name: '同学', mode: 'walk', speed: 1.2, loop: false,
    route: [[-208, -140], [-232, -200], [-248, -236], [-265, -270], [-285, -290]],
    outfit: { jacket: 0x5b6274, pants: 0x33302d, shoes: 0x2a2a2a, skin: 0xe5ba98, hair: 0x1d1815, backpack: 0x7a5c40, longHair: false },
    startFrac: 0.65,
  },
  {
    id: 'w6', name: '志愿者', mode: 'walk', speed: 1.25, loop: false,
    route: [[-431, -558], [-450, -600], [-469, -641], [-483, -680], [-498, -710], [-522, -747]],
    outfit: { jacket: 0x7a2f2a, pants: 0x2a2e36, shoes: 0xe6e0d6, skin: 0xeac09f, hair: 0x221b17, backpack: null, longHair: true },
    startFrac: 0.3,
  },
  {
    id: 'w7', name: '同学', mode: 'walk', speed: 1.3, loop: false,
    route: [[128, 10], [74, -101], [33, -184], [-20, -280], [-64, -400], [-100, -470]],
    outfit: { jacket: 0x2f4f5e, pants: 0x3e3b37, shoes: 0xdcd6ca, skin: 0xe7bc9b, hair: 0x231c17, backpack: 0x9a6c45, longHair: false },
    startFrac: 0.4,
  },
  {
    id: 'j1', name: '跑者', mode: 'jog', speed: 2.9, track: { cx: -146.6, cy: -218.2, rx: 75, ry: 55.5, dir: 1 },
    outfit: { jacket: 0xbb4a3c, pants: 0x1e242d, shoes: 0xf0f0f0, skin: 0xe8be9e, hair: 0x1b1613, backpack: null, longHair: false, shorts: true },
    startFrac: 0.1,
  },
  {
    id: 'j2', name: '跑者', mode: 'jog', speed: 3.25, track: { cx: -146.6, cy: -218.2, rx: 72.5, ry: 53, dir: -1 },
    outfit: { jacket: 0x3d6f8f, pants: 0x1d222a, shoes: 0xd8d8d8, skin: 0xe5b998, hair: 0x2a211c, backpack: null, longHair: true, shorts: true },
    startFrac: 0.45,
  },
  {
    id: 'j3', name: '跑者', mode: 'jog', speed: 2.65, track: { cx: -146.6, cy: -218.2, rx: 70, ry: 50.5, dir: 1 },
    outfit: { jacket: 0xd8c7a4, pants: 0x2a3038, shoes: 0xdd573d, skin: 0xecc3a3, hair: 0x1c1714, backpack: null, longHair: false, shorts: true },
    startFrac: 0.72,
  },
];

export const START = { x: 6, y: -86, yaw: Math.PI, pitch: 0.17, name: '主楼前草坪' };

export const ZONES = [
  { name: '主楼前广场', x: -15, y: -30, r: 42 },
  { name: '主楼前草坪', x: 0, y: -100, r: 58 },
  { name: '校训石 · 校园西路', x: -190, y: -122, r: 36 },
  { name: '丹青楼', x: -336, y: -80, r: 58 },
  { name: '图书馆', x: -350, y: -250, r: 60 },
  { name: '锦绣楼', x: -240, y: 108, r: 48 },
  { name: '科学会堂', x: -270, y: -30, r: 36 },
  { name: '体育场', x: -146, y: -220, r: 95 },
  { name: '知园', x: 2, y: -325, r: 46 },
  { name: '俭德园', x: 170, y: -190, r: 48 },
  { name: '红房子 · 知行桥', x: -430, y: -480, r: 42 },
  { name: '成栋路', x: 20, y: 10, r: 55 },
  { name: '文博楼 · 森林博物馆', x: -575, y: -600, r: 62 },
  { name: '成栋楼', x: -585, y: -700, r: 60 },
  { name: '南校区林荫道', x: -500, y: -660, r: 42 },
];
