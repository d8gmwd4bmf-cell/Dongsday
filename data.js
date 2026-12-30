/* 동스데이: 오픈월드 RPG — static data: classes, skills, items, guides */
window.DS = window.DS || {};

DS.CLASSES = {
  warrior: {
    id: 'warrior', name: '전사', icon: '⚔️', weaponType: 'sword',
    tag: '근접 폭딜 · 최고 체력',
    desc: '세마고 최강의 체력을 자랑하는 근접 전사. 대검을 휘둘러 적을 베고, 방패 돌진과 회오리로 적들을 쓸어버린다.',
    base: { hp: 80, mp: 70, atk: 23, def: 10, range: 3.1, atkCd: 0.72, speed: 6.1, crit: 0.08, mpRegen: 3.0 },
    growth: { hp: 9, mp: 5, atk: 3.5, def: 1.8 },
    colors: { skin: 0xf0c8a0, primary: 0xb9c7db, secondary: 0x5a6a86, pants: 0x2c3245, shoes: 0x1a1c28, cape: 0xc22030, weapon: 0xe8eef7, hair: 0x3a2c26 },
    skills: [
      { id: 'charge', name: '방패 돌진', icon: '🛡️', cost: 21, cd: 6, desc: '전방으로 돌진하며 적을 들이받아 공격력 190% 피해를 줍니다. 돌진 중 잠시 무적.' },
      { id: 'whirl', name: '회오리 베기', icon: '🌀', cost: 29, cd: 8, desc: '주변의 모든 적을 크게 베어 공격력 150% 피해를 줍니다.' },
      { id: 'warcry', name: '투지의 함성', icon: '📣', cost: 27, cd: 15, desc: '체력을 35% 회복하고 8초간 공격력이 40% 증가합니다.' }
    ]
  },
  mage: {
    id: 'mage', name: '마법사', icon: '🔮', weaponType: 'staff',
    tag: '원거리 폭발 · 광역 마법',
    desc: '차원 균열의 마력을 다루는 마법사. 원거리 마력탄을 쏘고, 운석과 얼음 폭발로 적을 쓸어버린다.',
    base: { hp: 50, mp: 120, atk: 28, def: 4, range: 11.5, atkCd: 0.95, speed: 6.0, crit: 0.07, mpRegen: 7.0 },
    growth: { hp: 6, mp: 12, atk: 4.3, def: 0.9 },
    colors: { skin: 0xf2cfae, primary: 0x6a3fd0, secondary: 0x3b1f86, pants: 0x2a1d52, shoes: 0x1c1238, cape: 0x9a5bff, weapon: 0xffe08a, hair: 0xd8d0ff },
    skills: [
      { id: 'meteor', name: '운석 낙하', icon: '☄️', cost: 37, cd: 7, desc: '가장 가까운 적의 위치에 거대한 운석을 떨어뜨려 공격력 230% 피해를 줍니다.' },
      { id: 'frost', name: '서리 폭발', icon: '❄️', cost: 32, cd: 9, desc: '주변에 얼음 파동을 퍼뜨려 공격력 120% 피해를 주고 적을 3초간 둔화시킵니다.' },
      { id: 'barrier', name: '비전 방벽', icon: '🔵', cost: 29, cd: 16, desc: '6초간 최대 체력의 35%만큼 피해를 흡수하는 방벽을 칩니다.' }
    ]
  },
  archer: {
    id: 'archer', name: '궁수', icon: '🏹', weaponType: 'bow',
    tag: '원거리 속사 · 높은 치명타',
    desc: '빠른 화살로 적을 꿰뚫는 궁수. 연사와 관통 사격, 민첩한 회피로 유리한 거리를 유지한다.',
    base: { hp: 57, mp: 85, atk: 24, def: 5.5, range: 12, atkCd: 0.58, speed: 6.7, crit: 0.16, mpRegen: 4.5 },
    growth: { hp: 7, mp: 7, atk: 3.7, def: 1.1 },
    colors: { skin: 0xf0c8a0, primary: 0x2f7d4a, secondary: 0x1d4d2e, pants: 0x3a2e22, shoes: 0x241a12, cape: 0x4fae6d, weapon: 0xc8913f, hair: 0x4a3122 },
    skills: [
      { id: 'multishot', name: '멀티샷', icon: '🎯', cost: 21, cd: 5, desc: '부채꼴로 화살 5발을 퍼붓습니다. 각 공격력 80% 피해.' },
      { id: 'pierce', name: '관통 사격', icon: '➡️', cost: 29, cd: 7, desc: '모든 적을 꿰뚫는 강력한 화살을 발사해 공격력 240% 피해를 줍니다.' },
      { id: 'flip', name: '회피 기동', icon: '🤸', cost: 19, cd: 8, desc: '뒤로 공중제비를 돌며 0.6초간 무적 상태로 거리를 벌립니다.' }
    ]
  }
};

DS.TIERS = [
  { key: 'normal', name: '일반', color: '#c8cfdb', mult: 1.0 },
  { key: 'rare', name: '희귀', color: '#4fb0ff', mult: 1.28 },
  { key: 'epic', name: '영웅', color: '#c47bff', mult: 1.62 },
  { key: 'legend', name: '전설', color: '#ffcf4d', mult: 2.05 },
  { key: 'mythic', name: '신화', color: '#ff405e', color2: '#ffd45a', mult: 2.75 }
];

DS.ITEM_NAMES = {
  weapon: ['세마 교련검', '목공실 톱날', '교탁 다리 몽둥이', '분필 메이스', '풍기위원 완장', '체육관 라켓', '야자실 각도기', '급식실 국자', '사물함 철판', '2반 분필봉', '황금 교장 지휘봉'],
  armor: ['세마 교복 상의', '체육복 집업', '교무실 담요', '야자 방석 갑옷', '풍기위원 조끼', '실내화 슬리퍼 갑옷', '수학여행 점퍼', '교탁 서랍 방패', '졸업앨범 철갑', '패딩 (복제품)']
};

DS.ENHANCE_MAX = 10;
/* chance to go from +n to +(n+1) */
DS.ENHANCE_RATE = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];

DS.expNeed = function (level) { return Math.round(70 + 55 * level + 9 * level * level); };

DS.tierOf = function (item) { return DS.TIERS[item.tier] || DS.TIERS[0]; };

DS.itemStats = function (item) {
  if (!item) return {};
  var boost = 1 + 0.12 * (item.enh || 0);
  if (item.slot === 'weapon') return { atk: Math.round(item.atk * boost) };
  var st = { def: Math.round(item.def * boost), hp: Math.round(item.hp * boost) };
  if (item.mp) st.mp = Math.round(item.mp * boost);
  if (item.atkBonus) st.atk = Math.round(item.atkBonus * boost);
  if (item.critBonus) st.crit = item.critBonus;
  return st;
};

DS.enhanceCost = function (item) {
  var enh = item.enh || 0;
  return {
    gold: Math.round(70 * (enh + 1) * (1 + item.reg * 0.85) * (1 + item.tier * 0.45)),
    stones: 1 + Math.floor(enh / 2) + (item.tier >= 2 ? 1 : 0)
  };
};

DS.enhanceRate = function (item) {
  var enh = item.enh || 0;
  if (enh >= DS.ENHANCE_MAX) return 0;
  return DS.ENHANCE_RATE[enh];
};

DS.rollTier = function (reg, bonus) {
  /* weights: normal, rare, epic, legend */
  var table = [
    [72, 24, 4, 0],
    [50, 36, 12, 2],
    [30, 40, 24, 6],
    [14, 34, 36, 16]
  ];
  var w = table[Math.max(0, Math.min(3, reg))].slice();
  if (bonus === 1) { w = [w[0] * 0.35, w[1], w[2] * 1.25, w[3] * 1.6]; }
  if (bonus === 2) { w = [0, w[1] * 0.4, w[2] * 1.2, w[3] * 2.2 + 25]; }
  var total = w[0] + w[1] + w[2] + w[3];
  var r = Math.random() * total;
  for (var i = 0; i < 4; i++) { r -= w[i]; if (r <= 0) return i; }
  return 0;
};

/* 닥터 동 전용 신화(신화 등급) 방어구 — 보스Only, 일반/엘리트/다른 보스 드롭 풀에서는 절대 나오지 않는다 */
DS.LOST_PADDINGS = {
  key: 'lost_paddings', slot: 'armor', name: '분실된 패딩', rarity: '신화', tier: 4, bossOnly: 'drdong', exclusive: true,
  def: 64, hp: 460, mp: 80, atkBonus: 12, critBonus: 0.05, reg: 3
};
DS.createLostPaddings = function () {
  var b = DS.LOST_PADDINGS;
  return {
    id: 'it' + (++DS._itemSeq) + Math.random().toString(36).slice(2, 7),
    slot: b.slot, name: b.name, rarity: b.rarity, tier: b.tier, enh: 0, reg: b.reg,
    bossOnly: b.bossOnly, exclusive: true,
    def: b.def, hp: b.hp, mp: b.mp, atkBonus: b.atkBonus, critBonus: b.critBonus
  };
};

DS._itemSeq = 0;
DS.genItem = function (slot, reg, tierIdx) {
  /* 일반 드롭 풀은 0~3(일반·희귀·영웅·전설)까지만 — 신화 등급/분실된 패딩은 절대 포함되지 않는다 */
  tierIdx = Math.max(0, Math.min(3, tierIdx));
  var tier = DS.TIERS[tierIdx];
  var v = 0.92 + Math.random() * 0.18;
  var names = DS.ITEM_NAMES[slot];
  var name = names[Math.floor(Math.random() * names.length)];
  var id = 'it' + (++DS._itemSeq) + Math.random().toString(36).slice(2, 7);
  if (slot === 'weapon') {
    return { id: id, slot: 'weapon', name: name, tier: tierIdx, enh: 0, reg: reg, atk: Math.round((10 + 6.5 * reg) * tier.mult * v) };
  }
  return { id: id, slot: 'armor', name: name, tier: tierIdx, enh: 0, reg: reg, def: Math.round((5 + 3.2 * reg) * tier.mult * v), hp: Math.round((30 + 24 * reg) * tier.mult * v) };
};

DS.GUIDE_LINES = [
  '"어이! 세마고 운동장에 차원 균열이 떴어! 같이 동현월드를 막아내자고!"',
  '"닥터 동? 옛날에 패딩 뺏긴 선배잖아... 세마고 애들 원망이 장난 아니라고!"',
  '"걱정 마! 내가 플레이보이승훈 아니냐! 어디서든 파티는 계속된다고!"',
  '"처음이면 직업부터 골라. 전사·마법사·궁수 다 센다고!"',
  '"몬스터 잡으면 장비가 떨어져! 강화석으로 무기 더 세게 만들 수 있어!"'
];

DS.GUIDE_TOPICS = [
  { key: 'world', label: '🌍 세계관' },
  { key: 'class', label: '⚔️ 직업 안내' },
  { key: 'control', label: '🎮 조작법' },
  { key: 'quest', label: '📜 퀘스트' },
  { key: 'boss', label: '👑 보스 정보' },
  { key: 'region', label: '🗺️ 지역 해금' }
];

/* 스토리 연동 시네마틱 나레이션 — 각 항목은 1회만 표시 (ds_narr 에 기록)
   speakers[i] = lines[i]의 화자: 'narr'(나레이션) | 'dong'(닥터 동) | 'seunghoon'(플레이보이승훈). 없으면 narr */
DS.NARR = {
  region_0: {
    chapter: '프롤로그 · 찢어진 하늘',
    speakers: ['narr', 'narr', 'narr'],
    lines: [
      '세마고등학교 운동장. 노을이 내려앉은 하늘 한가운데가 찢어져 있다.',
      '학교를 삼킨 차원 균열. 그 너머에서 닥터 동의 세계, 동현월드가 숨을 쉰다.',
      '패딩을 빼앗긴 그날의 원망이 모든 학생을 지우려 한다. 이제 막아야 한다.'
    ]
  },
  region_1: {
    chapter: '제2지역 · 심야의 교무실',
    speakers: ['narr', 'narr', 'narr'],
    lines: [
      '심야의 교무실. 깜빡이는 형광등 아래, 서류 더미가 괴물로 뒤틀린다.',
      '닥터 동의 손이 닿은 교무실은 이미 학교가 아니라 동현월드의 감시 초소다.',
      '자 폭풍과 야근 망령을 뚫고, 적발의 지배자에게로 나아가라.'
    ]
  },
  region_2: {
    chapter: '제3지역 · 황금의 교장실',
    speakers: ['narr', 'narr', 'narr'],
    lines: [
      '황금의 교장실. 대리석 바닥에 붉은 균열이 핏줄처럼 번져 있다.',
      '세마고의 권좌마저 동현월드에 무릎을 꿇었다. 황금이 어둠에 잠식되고 있다.',
      '무너진 질서의 끝에, 황금 지팡이를 든 교장이 기다린다.'
    ]
  },
  region_3: {
    chapter: '최종지역 · 무너진 교실',
    speakers: ['narr', 'narr', 'narr'],
    lines: [
      '2학년 2반. 교실은 이미 별이 부서지는 우주로 떠밀려 나왔다.',
      '칠판에는 동현월드로 통하는 포털이 열려 있고, 책상들이 궤도를 돈다.',
      '모든 학생이 지워지기 전에 — 이 세계의 주인을 막아야 한다.'
    ]
  },
  enc_0: {
    chapter: '보스 출현 · 축구왕 김민규',
    speakers: ['narr', 'narr'],
    lines: [
      '운동장을 지키는 건 축구왕 김민규. 그의 왕관은 이미 균열에 물들었다.',
      '그가 차는 모든 공은 재앙이 된다. 노을빛 잔디 위에서 길을 막아선다.'
    ]
  },
  enc_1: {
    chapter: '보스 출현 · 2학년 학년부장',
    speakers: ['narr', 'narr'],
    lines: [
      '2학년 학년부장. 붉은 자가 교무실 공기를 절반으로 갈라 놓는다.',
      '닥터 동의 앞잡이가 된 그는, 학생의 이름을 부르는 대신 지워 버린다.'
    ]
  },
  enc_2: {
    chapter: '보스 출현 · 세마고등학교장',
    speakers: ['narr', 'narr'],
    lines: [
      '세마고등학교장이 황금빛 후광을 두르고 서 있다.',
      '권좌의 주인이 바뀌어도, 황금은 아직 이 학교를 놓지 않았다.'
    ]
  },
  enc_3: {
    chapter: '최종 보스 · 닥터 동',
    /* 2번째 줄은 닥터 동의 직접 대사(따옴표) — 나머지는 나레이션 */
    speakers: ['narr', 'dong', 'narr'],
    lines: [
      '그가 있다. 낡은 패딩을 걸친 채, 무너진 2학년 2반의 우주 한가운데에.',
      '"세마고…… 이 학교도, 모든 학생도 전부 내 동현월드가 된다."',
      '패딩을 빼앗긴 그날의 원망이, 지금 학교 전체를 집어삼키려 한다.'
    ]
  },
  def_0: {
    chapter: '보스 격파 · 축구왕 김민규',
    speakers: ['narr', 'narr'],
    lines: [
      '축구왕 김민규가 쓰러졌다. 노을빛 운동장의 공기가 다시 숨을 쉰다.',
      '균열의 첫 사슬이 끊어졌다. 교무실 쪽에서 검은 빛이 일렁인다.'
    ]
  },
  def_1: {
    chapter: '보스 격파 · 2학년 학년부장',
    speakers: ['narr', 'narr'],
    lines: [
      '학년부장의 붉은 자가 부러져 바닥에 떨어졌다.',
      '무너진 교무실 한켠, 교장실로 이어지는 황금빛 균열이 드러난다.'
    ]
  },
  def_2: {
    chapter: '보스 격파 · 세마고등학교장',
    speakers: ['narr', 'narr'],
    lines: [
      '세마고등학교장이 황금 먼지와 함께 무너졌다.',
      '이제 남은 건 2학년 2반. 그리고 그곳의 주인, 닥터 동뿐이다.'
    ]
  },
  def_3: {
    chapter: '동현월드 붕괴',
    speakers: ['narr', 'narr'],
    lines: [
      '닥터 동이 무너진 공간 속으로 쓰러졌다. 패딩의 그림자가 산산이 흩어진다.',
      '동현월드가 무너진다. 세마고의 하늘에 다시 따뜻한 노을이 스며든다.'
    ]
  }
};
