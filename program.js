/*
 * Program ve esneme verisi — TEK KAYNAK: vault'taki
 *   50-Antrenman/Antrenman Programı.md (v1) ve 50-Antrenman/Esneme Rutini.md (v1.1)
 * Programı değiştirmek için yalnız bu dosyayı düzenle (README'ye bak).
 *
 * Hareket alanları:
 *   key    : hareketin kalıcı kimliği. Aynı hareket farklı seanslarda aynı key'i taşır,
 *            böylece "Son:" değerleri ve geçmiş seanslar arasında paylaşılır.
 *            Var olan bir key'i değiştirme; geçmiş kayıtlar ona bağlı.
 *   name   : görünen ad (vault'taki gibi)
 *   sets   : set sayısı
 *   reps   : [alt, üst] tekrar aralığı; "maks" ya da kardiyoda null
 *   rest   : dinlenme metni (vault'taki gibi). Sayaç aralığın alt değerini kullanır.
 *   note   : kısa teknik not
 *   unit   : "kg" | "lbs" (kablo istasyonları lbs). Uygulamada birime dokunarak değiştirilebilir.
 *   type   : "weight" (ağırlık + tekrar), "pullup" (tekrar + isteğe bağlı ek ağırlık),
 *            "max" (yalnız tekrar, maks), "cardio" (dakika)
 *   minutes: kardiyo için [alt, üst] dakika
 *   superset: aynı değeri taşıyan hareketler birlikte gösterilir (tur)
 *   rir    : hedef RIR metni
 *   skipOnBonusWeek: true ise aynı hafta Cumartesi bonus kaydedildiyse "Bu hafta atla"
 *
 * Isınma (PROGRAM.warmups, seans anahtarıyla): kaynak vault'taki
 *   "## Isınma protokolü (gün gün)" bölümü. Her madde { text, sub? } — text vault'taki
 *   maddenin aynısı, sub rampa setleri. Üst A ve Üst B aynı listeyi kullanır.
 *   Isınma işaretleri seansla saklanır ama "Son:" ve ilerleme önerisini etkilemez.
 */
(function (root) {
  // Isınma protokolü — vault: 50-Antrenman/Antrenman Programı.md, "Isınma protokolü (gün gün)"
  var WARMUP_UST = [
    { text: 'Genel: 3 dk bisiklet, eliptik ya da tempolu yürüyüş.' },
    { text: 'Kol çevirme: öne 10, geriye 10.' },
    { text: 'Band pull-apart: 15.' },
    { text: 'Band ya da sopayla omuz geçirme (pass-through): 10.' },
    { text: 'Band dış rotasyon (dirsek gövdede): her kol 12.' },
    { text: 'Hafif face pull: 15.' },
    { text: 'Günün ilk press hareketine rampa:', sub: [
      'Boş bar x 10',
      "Çalışma ağırlığının ~%50'si x 8 (bench 120 için 60)",
      '~%70 x 4 (85)',
      '~%85 x 2 (100)'
    ] },
    { text: 'İlk çekiş hareketinden (row, pulldown, barfiks) önce: hafif 1 set x 10.' },
    { text: 'Lateral raise ve izolasyonlarda ayrı ısınma gerekmez; istersen ilk sete çok hafif x 10.' }
  ];
  var WARMUPS = {
    ustA: WARMUP_UST,
    ustB: WARMUP_UST,
    altA: [
      { text: 'Genel: 3 dk bisiklet ya da eliptik.' },
      { text: 'Bacak sallama: öne-arkaya her bacak 10, yana her bacak 10.' },
      { text: 'Kalça çevirme (ayakta, diz yukarıda dışa doğru): her taraf 8.' },
      { text: 'Ayak bileği diz-duvar itişi: her taraf 10.' },
      { text: 'Bodyweight squat, altta 2 sn bekle: 10.' },
      { text: 'Glute bridge: 10.' },
      { text: 'Squat rampası:', sub: [
        'Boş bar x 10',
        '~%45 x 8 (60)',
        '~%65 x 5 (85)',
        '~%80 x 3 (105)',
        '~%90 x 1 (115)'
      ] },
      { text: 'Leg press ve diğerleri: ilk harekette hafif 1 set x 10, sonrakilerde gerekmez.' }
    ],
    altB: [
      { text: 'Genel: 3 dk bisiklet ya da eliptik.' },
      { text: "Bacak sallama ve kalça çevirme (Alt A'daki gibi)." },
      { text: 'Kalçadan menteşe (hip hinge), boş bar ya da sopayla: 10.' },
      { text: 'Glute bridge: 10.' },
      { text: 'RDL rampası: boş bar x 10, ~%50 x 8, ~%70 x 4, ~%85 x 2.' },
      { text: 'Hack squat: hafif 1 set x 10, orta 1 set x 5.' }
    ],
    bonus: [
      { text: 'Genel: 3 dk eliptik.' },
      { text: 'Kol çevirme 10/10, band pull-apart 15, band dış rotasyon her kol 12.' },
      { text: 'Her hareketin ilk setinden önce çok hafif 1 set x 10-12.' }
    ]
  };

  var PROGRAM = {
    version: 'v1 + ısınma + Bayesian notu (2026-12-08)',
    sessions: {
      ustA: {
        name: 'Üst A',
        focus: 'üst göğüs, sırt kalınlığı',
        exercises: [
          { key: 'incline-barbell', name: 'Incline barbell ya da Smith press', sets: 2, reps: [6, 10], rest: '2-3 dk', note: 'RIR 0-1. 40 kg dumbbell tavanı nedeniyle barbell\'a geçildi', unit: 'kg', type: 'weight', rir: '0-1' },
          { key: 'seated-cable-row-wide', name: 'Seated kablo row, geniş tutuş', sets: 2, reps: [8, 12], rest: '2 dk', note: 'Tepede 1 sn sık', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'machine-chest-press', name: 'Makine chest press', sets: 2, reps: [8, 12], rest: '2 dk', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'lat-pulldown', name: 'Lat pulldown', sets: 2, reps: [8, 12], rest: '2 dk', note: 'Tam açılış, göğse çek', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'cable-lateral-raise', name: 'Kablo lateral raise, tek kol', sets: 3, reps: [12, 20], rest: '60-90 sn', note: 'Her kol ayrı', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'overhead-cable-triceps', name: 'Overhead kablo triceps, halat', sets: 2, reps: [10, 15], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'bayesian-cable-curl', name: 'Bayesian kablo curl', sets: 2, reps: [10, 15], rest: '60-90 sn', note: 'Alt makara, kabloya sırt dön, kol gövdenin arkasında başlar. Gövde sabit kalacak kadar ağırlık; ön-arka adım, karın ve kalça sıkı; kabloya gövdeyi bükmeden geç', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'face-pull', name: 'Face pull', sets: 2, reps: [15, 20], rest: '60 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'wrist-curl', name: 'Wrist curl', sets: 2, reps: [12, 20], rest: '60 sn', note: 'Avuç yukarı, ağırlık parmak uçlarına yuvarlansın', unit: 'kg', type: 'weight', rir: '0' }
        ]
      },
      altA: {
        name: 'Alt A',
        focus: 'quad ağırlıklı',
        exercises: [
          { key: 'squat', name: 'Squat', sets: 2, reps: [5, 8], rest: '2-3 dk', note: 'RIR 0-1', unit: 'kg', type: 'weight', rir: '0-1' },
          { key: 'leg-press', name: 'Leg press', sets: 2, reps: [10, 15], rest: '2 dk', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'leg-extension', name: 'Leg extension', sets: 2, reps: [10, 15], rest: '90 sn', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'lying-leg-curl', name: 'Yatarak leg curl', sets: 2, reps: [10, 15], rest: '90 sn', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'smith-calf-raise', name: 'Smith standing calf raise', sets: 3, reps: [10, 15], rest: '60 sn', note: 'Altta 1 sn bekle, tam aç', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'cable-crunch', name: 'Cable crunch', sets: 2, reps: [10, 15], rest: '60 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' }
        ]
      },
      ustB: {
        name: 'Üst B',
        focus: 'sırt genişliği, omuz',
        exercises: [
          { key: 'bench-press', name: 'Bench press', sets: 2, reps: [5, 8], rest: '2-3 dk', note: 'RIR 0-1', unit: 'kg', type: 'weight', rir: '0-1' },
          { key: 'pullup', name: 'Barfiks', sets: 2, reps: 'maks', rest: '2-3 dk', note: '8 tekrarı geçince ağırlık eklenir', unit: 'kg', type: 'pullup', rir: '0' },
          { key: 'cable-row-close', name: 'Kablo row, dar tutuş', sets: 2, reps: [8, 12], rest: '2 dk', note: 'Tepede 1 sn sık', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'seated-db-shoulder-press', name: 'Oturarak dumbbell shoulder press', sets: 2, reps: [8, 12], rest: '2 dk', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'low-to-high-cable-fly', name: 'Aşağıdan yukarı kablo fly', sets: 2, reps: [12, 15], rest: '90 sn', note: 'Üst göğüs; 3-4 hafta ilerlemesi izlenecek', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'cable-lateral-raise', name: 'Kablo lateral raise, tek kol', sets: 3, reps: [12, 20], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'cable-rear-delt-fly', name: 'Rear delt fly, kablo', sets: 2, reps: [15, 20], rest: '60 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'triceps-pushdown', name: 'Triceps pushdown', sets: 2, reps: [10, 15], rest: 'tur arası 90 sn', note: 'Süperset: triceps pushdown + halatla hammer curl, 2 tur', unit: 'lbs', type: 'weight', rir: '0', superset: 'S1' },
          { key: 'rope-hammer-curl', name: 'Halatla hammer curl', sets: 2, reps: [10, 15], rest: 'tur arası 90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0', superset: 'S1' },
          { key: 'wrist-curl', name: 'Wrist curl', sets: 2, reps: [12, 20], rest: '60 sn', note: '', unit: 'kg', type: 'weight', rir: '0' }
        ]
      },
      altB: {
        name: 'Alt B',
        focus: 'kalça, arka bacak + yan omuz + karın + yürüyüş',
        exercises: [
          { key: 'rdl', name: 'RDL', sets: 2, reps: [6, 10], rest: '2-3 dk', note: 'RIR 0-1', unit: 'kg', type: 'weight', rir: '0-1' },
          { key: 'hack-squat', name: 'Hack squat', sets: 2, reps: [8, 12], rest: '2 dk', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'lying-leg-curl', name: 'Yatarak leg curl', sets: 2, reps: [10, 15], rest: '90 sn', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'smith-calf-raise', name: 'Smith standing calf raise', sets: 2, reps: [10, 15], rest: '60 sn', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'cable-lateral-raise', name: 'Kablo lateral raise, tek kol', sets: 2, reps: [12, 20], rest: '60 sn', note: 'Bonus Cumartesi haftasında atlanır', unit: 'lbs', type: 'weight', rir: '0', skipOnBonusWeek: true },
          { key: 'captains-chair', name: 'Captain\'s chair diz çekme', sets: 2, reps: 'maks', rest: '60 sn', note: 'Yoksa yerde bacak kaldırma', unit: 'kg', type: 'max', rir: '0' },
          { key: 'incline-walk', name: 'Eğimli yürüyüş', sets: 1, reps: null, minutes: [20, 30], rest: '—', note: '', unit: 'dk', type: 'cardio' }
        ]
      },
      bonus: {
        name: 'Bonus (isteğe bağlı)',
        focus: 'yan omuz, kol, ön kol, karın, kardiyo — 2 haftada bir Cumartesi',
        // Vault'taki bonus tablosunda dinlenme sütunu yok; "Genel kurallar"daki
        // izolasyon dinlenmesi (60-90 sn) kullanıldı.
        exercises: [
          { key: 'cable-lateral-raise', name: 'Kablo lateral raise, tek kol', sets: 3, reps: [12, 20], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'cable-rear-delt-fly', name: 'Rear delt fly, kablo', sets: 2, reps: [15, 20], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'bayesian-cable-curl', name: 'Bayesian kablo curl', sets: 2, reps: [10, 15], rest: '60-90 sn', note: 'Alt makara, kabloya sırt dön, kol gövdenin arkasında başlar. Gövde sabit kalacak kadar ağırlık; ön-arka adım, karın ve kalça sıkı; kabloya gövdeyi bükmeden geç', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'overhead-cable-triceps', name: 'Overhead kablo triceps', sets: 2, reps: [10, 15], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'wrist-curl', name: 'Wrist curl', sets: 2, reps: [12, 20], rest: '60-90 sn', note: '', unit: 'kg', type: 'weight', rir: '0' },
          { key: 'cable-crunch', name: 'Cable crunch', sets: 2, reps: [10, 15], rest: '60-90 sn', note: '', unit: 'lbs', type: 'weight', rir: '0' },
          { key: 'incline-walk-or-elliptical', name: 'Eğimli yürüyüş ya da eliptik', sets: 1, reps: null, minutes: [30, 45], rest: '—', note: '', unit: 'dk', type: 'cardio' }
        ]
      }
    },
    // Haftanın günü (0 = Pazar ... 6 = Cumartesi) → seans anahtarı. null = dinlenme (esneme).
    schedule: { 0: 'altB', 1: 'ustA', 2: 'altA', 3: null, 4: null, 5: 'ustB', 6: 'bonus' },
    warmups: WARMUPS,
    warmupNote: "Her seans ~8-10 dk. Statik (bekletmeli) esneme yok; hareketler dinamik. Isınma setleri tükenişe gitmez, yorulmadan bitirilir. Örnek ağırlıklar Antrenman Kaydı'ndaki son değerlerden (bench 120, squat 130); çalışma ağırlığı değişince yüzdelerle güncellenir.",
    stretches: [
      { name: 'Kedi-inek', dose: '10 yavaş tekrar', target: 'Omurga ısınma' },
      { name: 'Open book (yan yatarak göğüs açma)', dose: 'Her yön 8', target: 'Üst sırt rotasyonu' },
      { name: 'Couch stretch', dose: 'Her bacak 45-60 sn', target: 'Kalça önü; kalça sıkılı, bel çukurlaşmaz' },
      { name: 'Kapı çerçevesi göğüs esnetme', dose: '2 x 30-45 sn (omuz hizası + biraz yukarı)', target: 'Göğüs' },
      { name: '90/90 kalça ya da güvercin', dose: 'Her taraf 45 sn', target: 'Kalça rotasyonu' },
      { name: 'Ayakta öne sarkma, dizler hafif bükük', dose: '45 sn, orta şiddet', target: 'Arka bacak; havlu ve yer gerekmez' },
      { name: 'Boyun yan esnetme', dose: 'Her taraf 30 sn', target: 'Üst trapez' },
      { name: 'Çocuk pozu, kollar ileride', dose: '45 sn', target: 'Lat, sırt' },
      { name: 'Chin tuck', dose: '10 x 3-5 sn', target: 'Boyun derin fleksörleri' },
      { name: 'Wall slide', dose: '10', target: 'Alt trapez, kürek kontrolü' },
      { name: 'Kalça köprüsü (önce bel yere bastırılır)', dose: '12, tepede 2 sn', target: 'Kalça, leğen kontrolü' },
      { name: 'Dead bug', dose: 'Her taraf 8, bel yerde', target: 'Karın, leğen kontrolü' }
    ],
    stretchRules: [
      'Gerilme hissi var, ağrı yok (10 üzerinden 5-6).',
      'Nefes tutulmaz.',
      'Uzun statik esneme ağır antrenmandan hemen önce yapılmaz; akşam ya da antrenman sonrası.'
    ]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PROGRAM;
  else root.PROGRAM = PROGRAM;
})(this);
