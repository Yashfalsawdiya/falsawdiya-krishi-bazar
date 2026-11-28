import { VERIFIED_AGRI_PRODUCTS, VerifiedAgriProductRecord } from './verifiedAgriProducts';

export interface MalwaKnowledgeLookupResult {
  matched: boolean;
  matchStrength: 'strong' | 'partial' | 'none';
  matchedTopics: string[];
  knowledgeBlock: string;
}

interface CropTopicEntry {
  id: string;
  title: string;
  keywords: string[];
  summary: string;
  symptoms?: string;
  recommendedControl: string;
  dosageStandard: string;
  cautions: string;
}

interface CropKnowledgePack {
  id: string;
  cropName: string;
  aliases: string[];
  topics: CropTopicEntry[];
}

interface CompatibilityKnowledgeEntry {
  id: string;
  title: string;
  keywords: string[];
  verdict: string;
  reactionAndRisk: string;
  tankVsDripVsSoil: string;
  cautions: string;
}

export const SHAMGARH_UNIT_REFERENCE =
  `शामगढ़ / मालवा क्षेत्र माप मानक (ICAR / KVK / RVSKVV आधारित): 1 शामगढ़ पक्का बीघा = 27,225 वर्ग फीट (~0.625 एकड़) | 1 एकड़ ≈ 1.60 शामगढ़ पक्का बीघा | स्प्रे पानी: 150-200 लीटर/एकड़ (10-13 पंप 15L वाले) या 95-125 लीटर/पक्का बीघा (6-8 पंप 15L वाले)।`;

const MALWA_CROP_PACKS: CropKnowledgePack[] = [
  {
    id: 'garlic',
    cropName: 'लहसुन (Garlic)',
    aliases: ['लहसुन', 'लहसून', 'lahsun', 'lasun', 'lehsun', 'garlic', 'कंद'],
    topics: [
      {
        id: 'garlic_yellowing',
        title: 'लहसुन में पीलापन (Yellowing) — मुख्य कारण व सटीक इलाज',
        keywords: ['पीला', 'पीलापन', 'पिली', 'पीली', 'peela', 'pila', 'peeli', 'yellow', 'नोक', 'tip', 'सूख'],
        summary:
          'लहसुन में पीलापन मुख्यतः 5 कारणों से आता है: (1) अधिक सिंचाई/जलभराव, (2) थ्रिप्स कीट, (3) जड़ गलन/फफूँद, (4) नाइट्रोजन/सल्फर/ज़िंक की कमी, या (5) पाला/मौसम झटका।',
        symptoms:
          'नीचे की पुरानी पत्तियाँ गलकर पीली = ज्यादा पानी; नोक मुड़कर चांदी जैसी सफेदी व पीलापन = थ्रिप्स; पौधा उखाड़ने पर काली/सड़ी जड़ = जड़ गलन; पूरा खेत हल्का पीला = पोषक तत्व की कमी।',
        recommendedControl:
          '• जलभराव: 4-5 दिन सिंचाई रोकें, हल्की गुड़ाई से हवा दें।\n' +
          '• थ्रिप्स: Fipronil 5% SC (2 ml/L) या Imidacloprid 17.8% SL (0.5 ml/L) या Thiamethoxam 25% WG (0.4 gm/L); तेज प्रकोप में Spinetoram 11.7% SC (0.8 ml/L) या Alika (0.5 ml/L) + स्टिकर/सिलिकॉन चिपको।\n' +
          '• जड़ गलन: Carbendazim 12% + Mancozeb 63% WP (Saaf - 2.5 gm/L) या Thiophanate Methyl 70% WP (2 gm/L) से जड़ों के पास ड्रेचिंग/सिंचाई के साथ दें।\n' +
          '• पोषक तत्व व पाला: WDG Sulphur 80% (1.5-2 kg/एकड़ या ~1-1.25 kg/बीघा जमीन में / या 2 gm/L स्प्रे) + NPK 19:19:19 (5 gm/L) + Chelated Zinc Zn-EDTA (0.5-1 gm/L); पाले में हल्की सिंचाई व ह्यूमिक+अमीनो टॉनिक (2 ml/L)।',
        dosageStandard:
          'Fipronil 5% SC: 30 ml/15L पंप (250 ml/पक्का बीघा, 400 ml/एकड़) | Saaf ड्रेचिंग: 300-325 gm/पक्का बीघा (500 gm/एकड़) | 19:19:19 स्प्रे: 75 gm/15L पंप।',
        cautions:
          'सिंचाई जरूरत से ज्यादा न करें। थ्रिप्स व जड़ गलन की दवा का लेबल देखे बिना सल्फर/ज़िंक के साथ अंधाधुंध टैंक मिक्स न करें; कीटनाशक के साथ फफूँदनाशक मिलाते समय लेबल व pH जांचें।'
      },
      {
        id: 'garlic_thrips',
        title: 'लहसुन में थ्रिप्स व माइट्स प्रबंधन',
        keywords: ['थ्रिप्स', 'thrips', 'चुरड़ा', 'मरोड़', 'सफेदी', 'माइट्स', 'mites', 'जूँ', 'रस चूसक', 'रसचूसक'],
        summary:
          'थ्रिप्स लहसुन की पत्तियों का रस चूसते हैं जिससे पत्तियों पर सफेद/चांदी जैसी धारियाँ पड़ती हैं और नोक पीली होकर मुड़ जाती है।',
        recommendedControl:
          '• शुरुआती प्रकोप: नीला/पीला स्टिकी ट्रैप (8-10/एकड़, 5-6/पक्का बीघा) + Fipronil 5% SC (2 ml/L) या Imidacloprid 17.8% SL (0.5 ml/L)।\n' +
          '• मध्यम से तेज प्रकोप: Thiamethoxam 12.6% + Lambda-cyhalothrin 9.5% ZC (Alika - 0.4-0.5 ml/L) या Profenofos 40% + Cypermethrin 4% EC (2 ml/L) या Spinetoram 11.7% SC (0.8 ml/L) बदल-बदल कर स्प्रे करें। हर स्प्रे में नॉन-आयनिक सिलिकॉन स्टिकर (0.3-0.5 ml/L) जरूर मिलाएं क्योंकि लहसुन की पत्ती मोमी (waxy) होती है।',
        dosageStandard:
          'Alika: 7-8 ml/15L पंप (~50 ml/पक्का बीघा, 80 ml/एकड़) | Fipronil 5% SC: 30 ml/15L पंप (~250 ml/पक्का बीघा, 400 ml/एकड़)।',
        cautions:
          'एक ही रासायनिक समूह (जैसे बार-बार Fipronil या बार-बार Imidacloprid) लगातार न दोहराएं; शाम के समय स्प्रे करें।'
      },
      {
        id: 'garlic_blight',
        title: 'लहसुन में बैंगनी धब्बा (Purple Blotch) व झुलसा (Blight)',
        keywords: ['झुलसा', 'धब्बा', 'बैंगनी', 'purple', 'blotch', 'blight', 'काली', 'जलेबी', 'सफेद धब्बे'],
        summary:
          'सुबह की ओस, कोहरा और बादलों में पत्तियों पर बैंगनी-भूरे धब्बे और ऊपर से सिरे झुलसने की समस्या (Stemphylium / Alternaria) तेजी से फैलती है।',
        recommendedControl:
          '• शुरुआती रोकथाम: Mancozeb 75% WP (2.5 gm/L) या Propineb 70% WP (Antracol - 2.5 gm/L) या Chlorothalonil 75% WP (2 gm/L)।\n' +
          '• रोग बढ़ने पर सिस्टेमिक स्प्रे: Azoxystrobin 11% + Tebuconazole 18.3% SC (Custodia - 1.5 ml/L) या Tebuconazole 50% + Trifloxystrobin 25% WG (Nativo - 0.7-1 gm/L) या Azoxystrobin + Difenoconazole (Amistar Top - 1 ml/L) + सिलिकॉन स्टिकर।',
        dosageStandard:
          'Antracol/Mancozeb: 35-40 gm/15L पंप (~300 gm/पक्का बीघा, 500 gm/एकड़) | Custodia: 22-25 ml/15L पंप (~185 ml/पक्का बीघा, 300 ml/एकड़) | Amistar Top: 15 ml/15L पंप (125 ml/पक्का बीघा, 200 ml/एकड़)।',
        cautions:
          'अधिक नाइट्रोजन (यूरिया) देने से झुलसा तेजी से बढ़ता है। ट्राइकोडर्मा/माइकोराइजा जैसे जैविक उत्पाद के साथ रासायनिक फफूँदनाशक न मिलाएं।'
      },
      {
        id: 'garlic_fertilizer',
        title: 'लहसुन में बुवाई से कंद विकास तक खाद व सिंचाई प्रबंधन',
        keywords: ['खाद', 'उर्वरक', 'यूरिया', 'पोटाश', 'सल्फर', 'कैल्शियम', 'कंद', 'मोटा', 'आकार', 'साइज', 'पानी', 'सिंचाई', 'डोज', '19:19:19', '0:52:34', '0:0:50', 'बुवाई', 'बेसल'],
        summary:
          'लहसुन में चमकदार, ठोस व बड़े कंद के लिए संतुलित N-P-K के साथ सल्फर, ज़िंक, कैल्शियम और बोरॉन का सही समय पर (बिना असंगत मिश्रण के) उपयोग जरूरी है।',
        recommendedControl:
          '• बुवाई (बेसल - प्रति पक्का बीघा): अच्छी सड़ी गोबर खाद + DAP ~30-35 kg (या SSP 60-70 kg) + MOP (पोटाश) ~15-20 kg + बेंटोनाइट सल्फर 6 kg। (यदि माइकोराइजा डालें तो सल्फर से 10-15 दिन अलग रखें या पहले बुवाई में केवल रासायनिक खाद देकर बाद में अलग सिंचाई पर माइकोराइजा दें)।\n' +
          '• 25-35 दिन (वानस्पतिक वृद्धि): यूरिया 20-25 kg/पक्का बीघा + Chelated Zn-EDTA या 19:19:19 (1-1.5 kg/बीघा ड्रिप या 75 gm/15L पंप स्प्रे)।\n' +
          '• 45-60 दिन (कंद बनना शुरू): 0:52:34 (1-1.5 kg/बीघा ड्रिप या 75-100 gm/15L पंप)। **कैल्शियम नाइट्रेट (10-12 kg/बीघा)** देना हो तो इसे **सल्फेट/सल्फर या फॉस्फेट (0:52:34/DAP)** से अलग सिंचाई/दिन पर ही दें।\n' +
          '• 70-85 दिन (कंद भराव व चमक): 0:0:50 पोटाश (75-100 gm/15L पंप या 1.5-2 kg/बीघा ड्रिप) + बोरॉन (20% - 1 gm/L स्प्रे, अलग से जांच कर)। कटाई से 15 दिन पहले सिंचाई बंद करें।',
        dosageStandard:
          '1 शामगढ़ पक्का बीघा हेतु मात्रा ऊपर दी गई है (1 एकड़ के लिए लगभग 1.6 गुना करें)। फोलियर NPK: 5 gm/L पानी।',
        cautions:
          'कैल्शियम नाइट्रेट को सल्फेट/सल्फर/0:52:34/DAP के साथ एक ही टंकी या ड्रिप स्टॉक में कभी न मिलाएं। यूरिया की अधिक मात्रा कंद फटने व झुलसे को बढ़ाती है।'
      },
      {
        id: 'garlic_weed',
        title: 'लहसुन में खरपतवार नियंत्रण',
        keywords: ['खरपतवार', 'घास', 'चारा', 'निंदाई', 'weed', 'pendimethalin', 'oxyfluorfen', 'पेंडीमेथालिन'],
        summary:
          'बुवाई के तुरंत बाद अंकुरण-पूर्व (Pre-emergence) खरपतवारनाशी और जरूरत पड़ने पर शुरुआती पोस्ट-इमर्जेंस स्प्रे से साफ खेत मिलता है।',
        recommendedControl:
          '• बुवाई के 48 घंटे के अंदर (हल्की सिंचाई के बाद नमी में): Pendimethalin 30% EC (600-800 ml/पक्का बीघा यानी 1-1.25 L/एकड़) फ्लैट फैन नोजल से छिड़कें।\n' +
          '• 20-25 दिन पर (चौड़ी पत्ती + कुछ घास, 2-3 पत्ती अवस्था): Oxyfluorfen 23.5% EC (लगभग 0.8-1 ml/L पानी — लेबल अनुसार बहुत सावधानी से हल्का स्प्रे, अधिक खुराक से पत्ती झुलस सकती है) या निराई-गुड़ाई सबसे सुरक्षित है।',
        dosageStandard:
          'Pendimethalin 30% EC: 5-6 ml/L (~600-750 ml/पक्का बीघा, 1-1.2 L/एकड़)।',
        cautions:
          'किसी भी खरपतवारनाशी को खाद या कीटनाशक के साथ टैंक में न मिलाएं; बुवाई बाद स्प्रे में मिट्टी में नमी होना जरूरी है।'
      }
    ]
  },
  {
    id: 'onion',
    cropName: 'प्याज (Onion)',
    aliases: ['प्याज', 'कांदा', 'pyaj', 'pyaz', 'onion'],
    topics: [
      {
        id: 'onion_thrips_blight',
        title: 'प्याज में थ्रिप्स, पीली नोक व बैंगनी धब्बा (Purple Blotch)',
        keywords: ['थ्रिप्स', 'thrips', 'पीला', 'नोक', 'धब्बा', 'झुलसा', 'जलेबी', 'सड़न', 'गलाव', 'कंद', 'खाद'],
        summary:
          'प्याज में थ्रिप्स से पत्तियाँ मुड़ती/सफेद पड़ती हैं और जलेबी रोग (Twister/Anthracnose) व बैंगनी धब्बे से उत्पादन तेजी से गिरता है।',
        recommendedControl:
          '• थ्रिप्स नियंत्रण: Fipronil 5% SC (2 ml/L) या Carbosulfan 25% EC (2 ml/L) या Spinetoram 11.7% SC (0.8 ml/L) + सिलिकॉन स्टिकर (0.4 ml/L) जरूर मिलाएं।\n' +
          '• बैंगनी धब्बा / जलेबी / झुलसा: Propineb 70% WP (2.5 gm/L) या Azoxystrobin + Tebuconazole (Custodia - 1.5 ml/L) या Carbendazim + Mancozeb (2.5 gm/L)।\n' +
          '• कंद आकार व चमक: रोपाई के 45-60 दिन पर 0:52:34 (5 gm/L) व 65-80 दिन पर 0:0:50 (5 gm/L) + बोरॉन (1 gm/L); भंडारण वाले प्याज में कैल्शियम नाइट्रेट अलग से जमीन/ड्रिप में दें और कटाई से 15-20 दिन पहले पानी रोकें।',
        dosageStandard:
          'Fipronil: 250 ml/पक्का बीघा (400 ml/एकड़) | Custodia: 185 ml/पक्का बीघा (300 ml/एकड़)।',
        cautions:
          'जलेबी रोग वाले खेत में जलभराव न होने दें। कैल्शियम नाइट्रेट को सल्फर/फॉस्फेट के साथ एक घोल में न मिलाएं।'
      }
    ]
  },
  {
    id: 'soybean',
    cropName: 'सोयाबीन (Soybean)',
    aliases: ['सोयाबीन', 'soyabean', 'soybean', 'सोया'],
    topics: [
      {
        id: 'soybean_pests',
        title: 'सोयाबीन में इल्ली, गर्डल बीटल (चक्र भृंग) व तना मक्खी',
        keywords: ['इल्ली', 'सुंडी', 'गर्डल', 'बीटल', 'तना', 'मक्खी', 'रिंग', 'छेद', 'semilooper', 'girdle', 'stem', 'प्रकोप'],
        summary:
          'मालवा की सोयाबीन में सेमीलूपर, तंबाकू इल्ली (Spodoptera), गर्डल बीटल (तने पर 2 रिंग बनना) और तना मक्खी प्रमुख नुकसान करते हैं।',
        recommendedControl:
          '• अंडे व छोटी इल्ली + लंबी सुरक्षा: Chlorantraniliprole 18.5% SC (Coragen - 37.5 ml/पक्का बीघा, 60 ml/एकड़) या Emamectin Benzoate 5% SG (Proclaim - 50-62 gm/पक्का बीघा, 80-100 gm/एकड़)।\n' +
          '• इल्ली + गर्डल बीटल / तना मक्खी एक साथ: Chlorantraniliprole 9.3% + Lambda-cyhalothrin 4.6% ZC (Ampligo - 50-62 ml/पक्का बीघा, 80-100 ml/एकड़) या Thiamethoxam 12.6% + Lambda-cyhalothrin 9.5% ZC (Alika - 50 ml/पक्का बीघा, 80 ml/एकड़) या Profenofos + Cypermethrin (2 ml/L)।',
        dosageStandard:
          'Coragen: 0.4 ml/L (6 ml/15L पंप) | Ampligo: 0.5-0.7 ml/L (8-10 ml/15L पंप) | Proclaim: 0.5 gm/L (7.5-8 gm/15L पंप)।',
        cautions:
          'फूल आने के समय तेज सिंथेटिक पायरेथ्रॉयड से बचें ताकि परागण करने वाले मित्र कीट बचे रहें। गर्डल बीटल से सूखी टहनी दिखे तो पहले उसे तोड़कर खेत से बाहर नष्ट करें।'
      },
      {
        id: 'soybean_ymv_fungal',
        title: 'सोयाबीन में पीला मोज़ेक वायरस (YMV) व फफूँद रोग (राइज़ोक्टोनिया/एन्थ्रेक्नोज)',
        keywords: ['पीला', 'मोजेक', 'मोज़ेक', 'वाइरस', 'वायरस', 'सफेद मक्खी', 'yellow', 'mosaic', 'फली', 'सड़न', 'जड़', 'धब्बा'],
        summary:
          'पीला मोज़ेक वायरस सफेद मक्खी से फैलता है (वायरस की सीधी दवा नहीं है — वेक्टर नियंत्रण जरूरी है), जबकि फफूँद रोगों के लिए फफूँदनाशक प्रभावी हैं।',
        recommendedControl:
          '• पीला मोज़ेक (सफेद मक्खी रोकथाम): शुरुआती वायरस वाले पौधे उखाड़कर गाड़ दें + पीले स्टिकी ट्रैप लगाएं + Thiamethoxam 25% WG (0.4-0.5 gm/L) या Acetamiprid 20% SP (0.5 gm/L) या Diafenthiuron 50% WP (1.2 gm/L) का स्प्रे करें।\n' +
          '• एन्थ्रेक्नोज / पॉड ब्लाइट / पत्ती धब्बा: Azoxystrobin 11% + Tebuconazole 18.3% SC (Custodia - 1.5-2 ml/L; 185-200 ml/पक्का बीघा) या Tebuconazole + Trifloxystrobin (Nativo - 100 gm/पक्का बीघा, 160 gm/एकड़)।',
        dosageStandard:
          'Custodia: ~185-200 ml/पक्का बीघा (300 ml/एकड़) | Nativo: ~90-100 gm/पक्का बीघा (150-160 gm/एकड़)।',
        cautions:
          'फूल व फली बनते समय अत्यधिक जलभराव से नालियाँ खोलकर पानी निकालें। बीज उपचार (Carboxin + Thiram या Trichoderma अलग से) अगली फसल में अनिवार्य रखें।'
      },
      {
        id: 'soybean_weed',
        title: 'सोयाबीन में खरपतवार नियंत्रण',
        keywords: ['खरपतवार', 'घास', 'चारा', 'बोकना', 'दुद्धी', 'pursuit', 'targa', 'परसूट', 'टारगा', 'imazethapyr'],
        summary:
          'सोयाबीन में 15-22 दिन की अवस्था (जब खरपतवार 2-4 पत्ती के हों) पर पोस्ट-इमर्जेंस दवा सबसे अच्छा काम करती है।',
        recommendedControl:
          '• चौड़ी व कुछ सकरी पत्ती (15-20 दिन): Imazethapyr 10% SL (Pursuit - 250 ml/पक्का बीघा, 400 ml/एकड़) + अनुशंसित सरफेक्टेंट/अमोनियम सल्फेट।\n' +
          '• केवल सकरी पत्ती/घास (सांवा, मकड़ा, दूर्वा): Quizalofop Ethyl 5% EC (Targa Super - 250 ml/पक्का बीघा, 400 ml/एकड़) या Propaquizafop।\n' +
          '• ध्यान रहे: मिश्रित चौड़ी+सकरी के लिए सोडियम एसिफ्लुओरफेन + क्लोडिनाफॉप या इमाजेथापायर + इमाजमॉक्स विकल्प लेबल अनुसार उपयोग करें।',
        dosageStandard:
          'Pursuit: 2-2.5 ml/L (250 ml/पक्का बीघा, 400 ml/एकड़) | Targa Super: 2-2.5 ml/L (250 ml/पक्का बीघा, 400 ml/एकड़)।',
        cautions:
          'खरपतवारनाशी स्प्रे के समय मिट्टी में नमी होना जरूरी है। इसे कीटनाशक या तरल NPK के साथ एक टंकी में न मिलाएं।'
      }
    ]
  },
  {
    id: 'wheat',
    cropName: 'गेहूँ (Wheat)',
    aliases: ['गेहूँ', 'गेहूं', 'गेंहू', 'gehu', 'gehun', 'wheat'],
    topics: [
      {
        id: 'wheat_care',
        title: 'गेहूँ में सिंचाई, रतुआ (Rust), माहू व खाद प्रबंधन',
        keywords: ['सिंचाई', 'पानी', 'कल्ले', 'पीला', 'रतुआ', 'गेरूआ', 'rust', 'माहू', 'चेपा', 'तेला', 'खरपतवार', 'यूरिया', 'जिंक', 'खाद', 'बालियां'],
        summary:
          'गेहूँ में पहली सिंचाई 21 दिन (CRI जड़ बनते समय) सबसे महत्वपूर्ण है; पीलापन या रतुआ दिखते ही कारण पहचानकर उपचार करें।',
        recommendedControl:
          '• सिंचाई व खाद: 21 दिन (पहला पानी) व 40-45 दिन पर यूरिया (25-30 kg/पक्का बीघा या 45-50 kg/एकड़) + यदि ज़िंक की कमी हो तो Zinc Sulphate 33% (4-5 kg/पक्का बीघा बेसल/मिट्टी में अलग से) या Chelated Zn-EDTA (0.75-1 gm/L स्प्रे)। गाभा अवस्था में 0:52:34 व दाना भरते समय 0:0:50 (5 gm/L) स्प्रे।\n' +
          '• पीला/भूरा रतुआ (पत्तियों पर पीला/नारंगी पाउडर): Propiconazole 25% EC (1 ml/L; 125 ml/पक्का बीघा, 200 ml/एकड़) या Tebuconazole 25.9% EC (1 ml/L)।\n' +
          '• माहू/चेपा (Aphids): Imidacloprid 17.8% SL (0.4 ml/L) या Thiamethoxam 25% WG (0.3 gm/L)।\n' +
          '• खरपतवार (30-35 दिन पर): चौड़ी व संकरी दोनों के लिए Sulfosulfuron 75% + Metsulfuron 5% WG (कुल 10 gm/पक्का बीघा, 16 gm/एकड़) या Clodinafop + Metsulfuron।',
        dosageStandard:
          'Propiconazole: 15 ml/15L पंप | Sulfosulfuron+Metsulfuron: 16 gm/एकड़ (~10 gm/पक्का बीघा) सरफेक्टेंट के साथ।',
        cautions:
          'गेहूँ की खरपतवारनाशी को किसी अन्य कीटनाशक/यूरिया घोल के साथ टैंक में न मिलाएं। फूल आते समय यूरिया का छिड़काव न करें।'
      }
    ]
  },
  {
    id: 'gram',
    cropName: 'चना (Gram / Chickpea)',
    aliases: ['चना', 'चने', 'chana', 'gram', 'chickpea', 'घेंटी'],
    topics: [
      {
        id: 'gram_wilt_podborer',
        title: 'चने में उकठा (Wilt) व घेंटी/फली छेदक इल्ली (Helicoverpa)',
        keywords: ['उकठा', 'सूख', 'मुरझा', 'wilt', 'इल्ली', 'सुंडी', 'फली', 'घेंटी', 'छेदक', 'फूल', 'खाद', 'बोरॉन'],
        summary:
          'चने में दो बड़ी समस्याएँ आती हैं — जड़ से पौधा सूखना (उकठा/Wilt) और फूल-घेंटी के समय फली छेदक इल्ली (Helicoverpa)।',
        recommendedControl:
          '• उकठा (Wilt): खड़ी फसल में पानी कम व हल्का रखें; प्रभावित जड़ों के पास Carbendazim 12% + Mancozeb 63% WP (2.5 gm/L) या Thiophanate Methyl (2 gm/L) ड्रेचिंग करें। अगली बुवाई में Trichoderma viride (अलग से) या Carboxin + Thiram से बीज उपचार जरूर करें।\n' +
          '• फली छेदक इल्ली: 5-6 फेरोमोन ट्रैप व 10-15 पक्षी खूंटे (T-perch)/एकड़ लगाएं। रासायनिक नियंत्रण में Emamectin Benzoate 5% SG (0.5 gm/L; 50-60 gm/पक्का बीघा, 80-100 gm/एकड़) या Chlorantraniliprole 18.5% SC (Coragen - 0.4 ml/L; 37.5 ml/पक्का बीघा, 60 ml/एकड़) या Flubendiamide।\n' +
          '• फूल व दाना भराव: फूल आने से पहले व घेंटी बनते समय 0:52:34 (5 gm/L) + बोरॉन 20% (1 gm/L)।',
        dosageStandard:
          'Coragen: 6 ml/15L पंप (37.5 ml/पक्का बीघा, 60 ml/एकड़) | Emamectin 5% SG: 7.5-8 gm/15L पंप।',
        cautions:
          'चने में अनावश्यक सिंचाई से उकठा और अधिक वानस्पतिक बढ़वार बढ़ती है जिससे फूल कम आते हैं। कीटनाशक के साथ ट्राइकोडर्मा न मिलाएं।'
      }
    ]
  },
  {
    id: 'coriander_fenugreek',
    cropName: 'धनिया व मेथी (Coriander & Fenugreek)',
    aliases: ['धनिया', 'मेथी', 'dhaniya', 'dhania', 'methi', 'coriander', 'fenugreek', 'लौंगिया', 'भभूतिया'],
    topics: [
      {
        id: 'coriander_powdery_frost',
        title: 'धनिया व मेथी में भभूतिया (Powdery Mildew), लौंगिया, चेपा व जड़ गलन',
        keywords: ['भभूतिया', 'सफेद पाउडर', 'पाउडर', 'powdery', 'mildew', 'लौंगिया', 'पाला', 'चेपा', 'माहू', 'जड़', 'गलन', 'खाद'],
        summary:
          'मालवा की मसाला फसलों (धनिया व मेथी) में सफेद पाउडर (Powdery Mildew), तना सूजन/लौंगिया (Stem Gall), और चेपा से भारी नुकसान होता है।',
        recommendedControl:
          '• भभूतिया (Powdery Mildew): Wettable Sulphur 80% WDG (2-2.5 gm/L; ~250-300 gm/पक्का बीघा, 400-500 gm/एकड़) या Hexaconazole 5% EC (1.5-2 ml/L) या Azoxystrobin + Tebuconazole (1.25-1.5 ml/L)।\n' +
          '• लौंगिया (Stem Gall) व जड़ गलन: शुरुआती नियंत्रण हेतु Hexaconazole या Propiconazole (1 ml/L) + हल्की ड्रेचिंग Carbendazim + Mancozeb (2 gm/L)।\n' +
          '• चेपा/माहू: Imidacloprid 17.8% SL (0.4-0.5 ml/L) या Thiamethoxam 25% WG (0.3-0.4 gm/L) शाम के समय (मधुमक्खियों के जाने के बाद)।\n' +
          '• पाला बचाव: मेड़ों पर धुआं, शाम को हल्की सिंचाई व वेटेबल सल्फर (2 gm/L) ठंड से बचाव में सहायक है।',
        dosageStandard:
          'Wettable Sulphur 80% WDG: 30-35 gm/15L पंप (~250-300 gm/पक्का बीघा) | Hexaconazole 5% EC: 25-30 ml/15L पंप।',
        cautions:
          'धनिया में फूल अवस्था पर तेज दोपहर में सल्फर स्प्रे न करें (तापमान 35°C से ऊपर हो तो पत्तियाँ झुलस सकती हैं)। मधुमक्खी सुरक्षा हेतु कीटनाशक शाम को ही छिड़कें।'
      }
    ]
  },
  {
    id: 'mustard_maize',
    cropName: 'सरसों व मक्का (Mustard & Maize)',
    aliases: ['सरसों', 'सरसो', 'रायड़ा', 'sarson', 'sarso', 'mustard', 'मक्का', 'makka', 'maize', 'corn'],
    topics: [
      {
        id: 'mustard_aphids_whiterust',
        title: 'सरसों में माहू/चेपा (Aphids) व सफेद रतुआ (White Rust)',
        keywords: ['सरसों', 'सरसो', 'रायड़ा', 'माहू', 'चेपा', 'मोयला', 'रतुआ', 'सफेद', 'सल्फर', 'तेल'],
        summary:
          'सरसों में फली बनते समय चेपा/माहू और कोहरे में सफेद रतुआ से दाने छोटे रह जाते हैं; तेल की मात्रा बढ़ाने के लिए सल्फर आवश्यक है।',
        recommendedControl:
          '• चेपा/माहू: Thiamethoxam 25% WG (0.4 gm/L; ~65 gm/पक्का बीघा, 100 gm/एकड़) या Imidacloprid 17.8% SL (0.5 ml/L) शाम को छिड़कें।\n' +
          '• सफेद रतुआ / अल्टरनेरिया झुलसा: Metalaxyl 8% + Mancozeb 64% WP (2.5 gm/L; ~300 gm/पक्का बीघा, 500 gm/एकड़)।\n' +
          '• तेल व दाने भराव: बुवाई में सल्फर (6 kg/पक्का बीघा) व 40-50 दिन पर 0:52:34 + बोरॉन 20% (1 gm/L)।',
        dosageStandard:
          'Metalaxyl+Mancozeb: 35-40 gm/15L पंप | Thiamethoxam 25% WG: 6 gm/15L पंप।',
        cautions:
          'फूलों पर मधुमक्खियों के समय (सुबह-दोपहर) कीटनाशक स्प्रे से बचें — शाम 4 बजे के बाद ही छिड़काव करें।'
      },
      {
        id: 'maize_faw',
        title: 'मक्का में फॉल आर्मीवर्म (FAW इल्ली) व पोषण प्रबंधन',
        keywords: ['मक्का', 'makka', 'maize', 'पोंगा', 'गभ्भा', 'फॉल आर्मीवर्म', 'faw', 'इल्ली', 'तना छेदक'],
        summary:
          'मक्का में फॉल आर्मीवर्म पोंगे (गभ्भे) के अंदर बैठकर पत्तियों को खाती है और बुरादा छोड़ती है — इसके लिए सीधे पोंगे में लक्ष्य स्प्रे जरूरी है।',
        recommendedControl:
          '• फॉल आर्मीवर्म (FAW): पोंगे के अंदर नोजल ले जाकर Spinetoram 11.7% SC (0.5-0.8 ml/L; 110-125 ml/पक्का बीघा, 180-200 ml/एकड़) या Emamectin Benzoate 5% SG (0.5 gm/L; 50-62 gm/पक्का बीघा, 80-100 gm/एकड़) या Chlorantraniliprole 18.5% SC (0.4 ml/L) का स्प्रे करें।\n' +
          '• पोषण: यूरिया टॉप ड्रेसिंग के साथ ज़िंक (अगर बेसल में नहीं दिया तो Chelated Zn-EDTA 1 gm/L स्प्रे)।',
        dosageStandard:
          'Emamectin 5% SG: 7.5-8 gm/15L पंप सीधे पोंगे में | Coragen: 6 ml/15L पंप।',
        cautions:
          'मक्का में ऊपर से हल्का स्प्रे करने के बजाय पोंगे के अंदर घोल जाना जरूरी है; तेज धूप में स्प्रे न करें।'
      }
    ]
  },
  {
    id: 'citrus',
    cropName: 'संतरा (Mandarin / Santra)',
    aliases: ['संतरा', 'नींबू', 'मौसंबी', 'santra', 'orange', 'mandarin', 'citrus', 'बगीचा', 'गमोसिस'],
    topics: [
      {
        id: 'citrus_diseases_care',
        title: 'संतरे में गमोसिस (गोंद निकलना), फल झड़ना, कैंकर व बहार प्रबंधन',
        keywords: ['गमोसिस', 'गोंद', 'छाल', 'फल झड़', 'झड़ना', 'कैंकर', 'सायला', 'माइट्स', 'थ्रिप्स', 'बहार', 'बोर्डो'],
        summary:
          'शामगढ़-मालवा के संतरा बगीचों में तने से गोंद निकलना (Phytophthora गमोसिस), सिट्रस कैंकर, फल झड़ना और सायला/माइट्स मुख्य समस्याएँ हैं।',
        recommendedControl:
          '• गमोसिस (तना सड़न): प्रभावित छाल को साफ चाकू से खुरचकर तने पर बोर्डो पेस्ट (1:1:10 कॉपर सल्फेट+चूना+पानी) या Metalaxyl + Mancozeb का लेप लगाएं; थाल में Fosetyl-Al (2.5 gm/L) या Metalaxyl + Mancozeb (2.5 gm/L) से ड्रेचिंग करें और थाल में पानी सीधे तने से सटाकर न भरें (रिंग विधि से सिंचाई करें)।\n' +
          '• सिट्रस कैंकर (पत्तियों/फलों पर खुरदरे धब्बे): Copper Oxychloride (Blitox/Blue Copper - 2.5-3 gm/L अकेले) + Streptocycline लेबल अनुसार।\n' +
          '• सायला/थ्रिप्स/माइट्स: नए कल्लों के समय Imidacloprid (0.5 ml/L) या Abamectin / Fenazaquin (माइट्स हेतु 1.5-2 ml/L)।\n' +
          '• फल झड़ना रोकथाम: सही नमी प्रबंधन + Planofix (NAA 0.25 ml/L यानी 1 ml/4.5L पानी मात्रा सावधानी से) या बोरोन/सूक्ष्म पोषक तत्व + फफूँद रोकथाम हेतु Carbendazim (1 gm/L)।',
        dosageStandard:
          'Blue Copper (COC): 40-45 gm/15L पंप (अकेले स्प्रे करें) | Metalaxyl+Mancozeb ड्रेचिंग: 25 gm/10L पानी प्रति पेड़ थाल।',
        cautions:
          'बोर्डो मिश्रण या ब्लू कॉपर को किसी भी अन्य रासायनिक कीटनाशक, सल्फर या खाद के साथ टैंक में न मिलाएं। NAA (Planofix) की मात्रा जरा भी ज्यादा होने पर पत्ते/फल मुड़ सकते हैं।'
      }
    ]
  }
];

const VERIFIED_COMPATIBILITY_ENTRIES: CompatibilityKnowledgeEntry[] = [
  {
    id: 'ca_sulphate_phosphate',
    title: 'कैल्शियम नाइट्रेट + सल्फेट खाद / सल्फर / फॉस्फेट (DAP, SSP, 12:61:00, 0:52:34, 19:19:19)',
    keywords: ['calcium', 'कैल्शियम', 'nitrate', 'नाइट्रेट', 'sulphate', 'sulfate', 'सल्फेट', 'sulphur', 'सल्फर', 'गंधक', 'phosphate', 'फॉस्फेट', 'फॉस्फोरस', 'dap', 'ssp', 'map', '12:61:00', '19:19:19', '0:52:34', 'npk', '0:0:50'],
    verdict: 'नहीं — इन्हें एक साथ टैंक या एक ही ड्रिप स्टॉक सॉल्यूशन में कभी न मिलाएं।',
    reactionAndRisk:
      'कैल्शियम + सल्फेट मिलने पर अघुलनशील Calcium Sulphate (जिप्सम) और कैल्शियम + फॉस्फेट मिलने पर Calcium Phosphate की सफेद गाद/अवक्षेप बन जाती है। इससे ड्रिप व नोजल चोक होते हैं, पोषक तत्व लॉक हो जाते हैं और सल्फर स्प्रे के साथ कैल्शियम मिलाने से घोल अस्थिर होकर पत्ती झुलस सकती है।',
    tankVsDripVsSoil:
      '• स्प्रे टैंक: साथ न मिलाएं, अलग-अलग दिन स्प्रे करें।\n' +
      '• ड्रिप (फर्टीगेशन): हमेशा अलग Tank A (Calcium Nitrate) और Tank B (Phosphate/Sulphate/NPK) में रखें, या 2-3 दिन/अलग सिंचाई चक्र में दें और बीच में लाइन सादा पानी से फ्लश करें।\n' +
      '• मिट्टी (Soil): एक ही खेत में अलग-अलग दिनों व अलग सिंचाई पर बारी-बारी से उपयोग कर सकते हैं।',
    cautions:
      'केवल सादा Jar Test देख कर इन्हें सुरक्षित न मानें — कम सांद्रता में गाद देर से बन सकती है जो ड्रिप में जम जाती है।'
  },
  {
    id: 'p_zinc',
    title: 'फॉस्फोरस / फॉस्फेट (DAP, SSP, 12:61:00, NPK) + ज़िंक सल्फेट बनाम चिलेटेड ज़िंक (Zn-EDTA)',
    keywords: ['zinc', 'ज़िंक', 'जिंक', 'phosphate', 'फॉस्फेट', 'फॉस्फोरस', 'dap', 'ssp', '12:61:00', '19:19:19', '0:52:34', 'edta', 'chelated', 'चिलेटेड'],
    verdict: 'साधारण ज़िंक सल्फेट को फॉस्फोरस खाद के साथ बिल्कुल न मिलाएं; चिलेटेड Zn-EDTA ही पतले घोल/स्प्रे में सावधानी से चल सकता है।',
    reactionAndRisk:
      'अकार्बनिक ज़िंक सल्फेट (21% या 33%) और फॉस्फेट खाद मिलने पर अघुलनशील Zinc Phosphate (पत्थर जैसा लॉक-अप) बन जाता है जिससे पौधे को न फॉस्फोरस मिलता है और न ही ज़िंक। इसके विपरीत, चिलेटेड ज़िंक (Zn-EDTA) में EDTA अणु ज़िंक को सुरक्षित घेरे में रखता है।',
    tankVsDripVsSoil:
      '• स्प्रे टैंक: ज़िंक सल्फेट + 19:19:19/0:52:34 न मिलाएं; फोलियर स्प्रे में सही pH (5.5-6.5) पर Zn-EDTA (0.5-1 gm/L) पतले घोल में लेबल अनुसार मिलाया जा सकता है।\n' +
      '• ड्रिप स्टॉक: गाढ़े स्टॉक टैंक में Zn-EDTA भी फॉस्फेट के साथ ज्यादा देर या तेज pH पर न रखें — अलग चलाना सबसे सुरक्षित।\n' +
      '• मिट्टी (Soil): बुवाई में DAP/SSP के साथ ज़िंक सल्फेट मिलाकर न डालें — 10-15 दिन का अंतर रखें या दानेदार/अलग कतार में दें।',
    cautions:
      'गाढ़ा स्टॉक घोल और खारा/क्षारीय पानी (उच्च pH) चिलेट को भी कमजोर कर सकता है।'
  },
  {
    id: 'mycorrhiza_sulphur_fungicide',
    title: 'माइकोराइजा / ट्राइकोडर्मा / जैविक खाद + सल्फर या रासायनिक फफूँदनाशक',
    keywords: ['mycorrhiza', 'माइकोराइजा', 'माइकोराइज़ा', 'trichoderma', 'ट्राइकोडर्मा', 'rhizobium', 'राइजोबियम', 'psb', 'azotobacter', 'जैविक', 'biofertilizer', 'sulphur', 'सल्फर', 'गंधक', 'fungicide', 'फफूँदनाशक', 'मित्र फफूंद'],
    verdict: 'नहीं — माइकोराइजा/ट्राइकोडर्मा को सल्फर या किसी भी रासायनिक फफूँदनाशक के साथ बिल्कुल न मिलाएं।',
    reactionAndRisk:
      'माइकोराइजा और ट्राइकोडर्मा जीवित मित्र फफूँद (Beneficial Fungi) हैं, जबकि सल्फर एक फफूँदनाशक की तरह काम करता है। साथ मिलाने पर सल्फर व रासायनिक फफूँदनाशक इन मित्र फफूँदों और जीवित जीवाणुओं को मार/निष्क्रिय कर देते हैं, जिससे पूरा जैविक लाभ खत्म हो जाता है।',
    tankVsDripVsSoil:
      '• स्प्रे टैंक / ड्रिप: एक साथ बिल्कुल न चलाएं।\n' +
      '• मिट्टी में उपयोग: रासायनिक फफूँदनाशक या सल्फर देने के कम से कम 10 से 15 दिन बाद ही माइकोराइजा या ट्राइकोडर्मा (सड़ी गोबर खाद/कंपोस्ट में मिलाकर) जमीन में डालें।',
    cautions:
      'ध्यान रखें — Jar Test कभी नहीं बताता कि मित्र फफूँद या जीवाणु जिंदा बचे हैं या मर गए हैं!'
  },
  {
    id: 'copper_blue_vs_chelated',
    title: 'ब्लू कॉपर (Copper Oxychloride) बनाम चिलेटेड कॉपर (Copper-EDTA)',
    keywords: ['copper', 'कॉपर', 'ब्लू कॉपर', 'blue copper', 'oxychloride', 'ऑक्सीक्लोराइड', 'hydroxide', 'bordeaux', 'बोर्डो', 'chelated', 'चिलेटेड', 'चीलेटेड', 'edta'],
    verdict:
      'ब्लू कॉपर (COC) को टैंक में हमेशा अकेले ही स्प्रे करें; चिलेटेड कॉपर (Cu-EDTA) एक घुलनशील सूक्ष्म पोषक तत्व है जिसे केवल उपयुक्त लेबल व न्यूट्रल pH पर सीमित उत्पादों के साथ मिलाया जा सकता है।',
    reactionAndRisk:
      '• ब्लू कॉपर (COC / Hydroxide / Bordeaux) तांबे के अकार्बनिक कणों वाला क्षारीय/अस्थिर फफूँदनाशक है — अन्य कीटनाशक या खाद के साथ मिलाने से घोल फटता (flocculation) है और पत्तियाँ जलने (phytotoxicity) का भारी खतरा रहता है।\n' +
      '• चिलेटेड कॉपर (Cu-EDTA) अलग रसायन है, पर इसे भी तेज क्षारीय घोल, लाइम-सल्फर, बोर्डो, खरपतवारनाशी या जीवित जैविक फफूँदनाशक के साथ मिलाना गलत है।',
    tankVsDripVsSoil:
      '• स्प्रे टैंक: ब्लू कॉपर अकेले स्प्रे करें; चिलेटेड कॉपर-EDTA लेबल अनुमति होने पर न्यूट्रल pH वाले घुलनशील NPK या सामान्य कीटनाशक के साथ सुबह/शाम ठंडे समय में ही आज़माया जा सकता है (हमेशा पहले लेबल जांचें)।\n' +
      '• ड्रिप/मिट्टी: अत्यधिक गाढ़े कैल्शियम/फॉस्फेट स्टॉक से अलग रखें।',
    cautions:
      'दोनों उत्पादों की रासायनिक प्रकृति एक नहीं है — लेबल पढ़कर ही प्रयोग करें और तेज धूप में स्प्रे न करें।'
  },
  {
    id: 'herbicides_and_sulphur_ec',
    title: 'खरपतवारनाशी (Herbicides) व वेटेबल सल्फर के साथ टैंक मिक्स सावधानी',
    keywords: ['herbicide', 'खरपतवारनाशी', 'roundup', 'glyphosate', 'paraquat', 'imazethapyr', 'pursuit', '2,4-d', 'pendimethalin', 'targa', 'jar test', 'जार टेस्ट', 'sulphur', 'सल्फर'],
    verdict: 'खरपतवारनाशी को उर्वरक, कीटनाशक या फफूँदनाशक के साथ टैंक में न मिलाएं; सल्फर को EC तेल वाली दवाओं व तेज धूप में न मिलाएं।',
    reactionAndRisk:
      'खरपतवारनाशी के साथ खाद या अन्य दवा मिलाने से पत्तियाँ झुलस सकती हैं या खरपतवार मारने की क्षमता घट (Antagonism) जाती है। इसी तरह वेटेबल सल्फर को EC (Emulsifiable Concentrate) तेल वाली दवाओं के साथ या 35°C से अधिक तापमान में स्प्रे करने पर पत्तियों पर जलन/धब्बे आते हैं।',
    tankVsDripVsSoil:
      '• स्प्रे टैंक: खरपतवारनाशी हमेशा अकेले (केवल लेबल-अनुमोदित सरफेक्टेंट/AMS के साथ) साफ पानी में स्प्रे करें।\n' +
      '• सल्फर स्प्रे: ठंडे मौसम (सुबह या शाम) में अलग स्प्रे करना सबसे सुरक्षित है।',
    cautions:
      'Jar Test की सीमा: जार टेस्ट केवल यह दिखाता है कि टंकी में घोल फटा या गाद जमी या नहीं — यह दवा के असर घटने, फसल झुलसने या मित्र कीट/फफूँद को नुकसान की गारंटी नहीं देता।'
  }
];

function normalizeSearchText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[।,?!.;:()"'[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countKeywordHits(haystack: string, keywords: string[]): number {
  let hits = 0;
  for (const kw of keywords) {
    const cleanKw = kw.toLowerCase().trim();
    if (!cleanKw) continue;
    if (haystack.includes(cleanKw)) {
      hits += cleanKw.length >= 6 ? 2 : 1;
    }
  }
  return hits;
}

function formatVerifiedProductCompact(p: VerifiedAgriProductRecord): string {
  const parts = [
    `• **${p.productName}** (${p.technicalName})`,
    `  फसल: ${p.targetCrops}`,
    `  मुख्य उपयोग: ${p.targetPests}`,
    `  उपयोग व मात्रा: ${p.usage}`,
    `  मेल (Compatible): ${p.compatibleProducts} | न मिलाएं (Incompatible): ${p.incompatibleProducts}`,
    `  प्रतीक्षा अवधि (PHI): ${p.waitingPeriod}`
  ];
  return parts.join('\n');
}

export function lookupMalwaKnowledge(
  question: string,
  history: { role: string; text: string }[] = [],
  options?: { isFreshSearch?: boolean }
): MalwaKnowledgeLookupResult {
  const normalizedQuestion = normalizeSearchText(question);
  const recentHistory = history
    .slice(-4)
    .map((h) => h.text || '')
    .join(' ');
  const combinedText = normalizeSearchText(`${question} ${recentHistory}`);

  const matchedTopics: string[] = [];
  const blocks: string[] = [];

  // 1. Match Verified Compatibility Matrix
  const compatScores = VERIFIED_COMPATIBILITY_ENTRIES.map((entry) => ({
    entry,
    qHits: countKeywordHits(normalizedQuestion, entry.keywords),
    cHits: countKeywordHits(combinedText, entry.keywords)
  }))
    .filter((x) => x.cHits >= 2 || x.qHits >= 2)
    .sort((a, b) => (b.qHits !== a.qHits ? b.qHits - a.qHits : b.cHits - a.cHits));

  const isMixingContext = /(मिला|मिक्स|मिश्रण|साथ में|एक साथ|टंकी|टैंक|डाल सक|mix|compatib|incompatib|drip|ड्रिप|फर्टीगेशन|jar test|जार टेस्ट)/i.test(
    combinedText
  );

  let strongCompatMatch = false;
  if (compatScores.length > 0 && (isMixingContext || compatScores[0].qHits >= 3)) {
    const selectedCompat = compatScores.slice(0, 2);
    if (selectedCompat[0].cHits >= 3) {
      strongCompatMatch = true;
    }
    for (const { entry } of selectedCompat) {
      matchedTopics.push(`Compatibility: ${entry.title}`);
      blocks.push(
        `[सत्यापित MIXING COMPATIBILITY — ICAR/KVK मानक] ${entry.title}\n` +
        `- निष्कर्ष: ${entry.verdict}\n` +
        `- रासायनिक/जैविक असर: ${entry.reactionAndRisk}\n` +
        `- Tank बनाम Drip बनाम Soil:\n${entry.tankVsDripVsSoil}\n` +
        `- सावधानी: ${entry.cautions}`
      );
    }
  }

  // 2. Match Malwa / Shamgarh Crop Knowledge Packs
  const cropMatches = MALWA_CROP_PACKS.map((pack) => {
    const qCropHits = countKeywordHits(normalizedQuestion, pack.aliases);
    const cCropHits = countKeywordHits(combinedText, pack.aliases);
    return { pack, qCropHits, cCropHits };
  })
    .filter((m) => m.cCropHits > 0)
    .sort((a, b) => (b.qCropHits !== a.qCropHits ? b.qCropHits - a.qCropHits : b.cCropHits - a.cCropHits));

  let strongCropMatch = false;
  if (cropMatches.length > 0) {
    const topCrop = cropMatches[0].pack;
    const topicScores = topCrop.topics
      .map((topic) => ({
        topic,
        qScore: countKeywordHits(normalizedQuestion, topic.keywords),
        cScore: countKeywordHits(combinedText, topic.keywords)
      }))
      .sort((a, b) => (b.qScore !== a.qScore ? b.qScore - a.qScore : b.cScore - a.cScore));

    const matchedSubTopics = topicScores.filter((t) => t.cScore > 0).slice(0, 2);
    const chosenTopics =
      matchedSubTopics.length > 0 ? matchedSubTopics.map((t) => t.topic) : topCrop.topics.slice(0, 2);

    if (matchedSubTopics.length > 0 && (matchedSubTopics[0].qScore > 0 || matchedSubTopics[0].cScore >= 2)) {
      strongCropMatch = true;
    }

    for (const topic of chosenTopics) {
      matchedTopics.push(`${topCrop.cropName}: ${topic.title}`);
      blocks.push(
        `[सत्यापित मालवा/शामगढ़ फसल गाइड — ICAR/KVK/CIBRC] ${topCrop.cropName} — ${topic.title}\n` +
        `- मुख्य सार: ${topic.summary}\n` +
        (topic.symptoms ? `- लक्षण पहचान: ${topic.symptoms}\n` : '') +
        `- अनुशंसित नियंत्रण व उपचार:\n${topic.recommendedControl}\n` +
        `- सटीक मानक डोज़: ${topic.dosageStandard}\n` +
        `- विशेष सावधानी: ${topic.cautions}`
      );
    }
  }

  // 3. Match CIBRC/FCO Verified Agrochemical Records
  const productMatches = VERIFIED_AGRI_PRODUCTS.map((prod) => ({
    prod,
    qHits: countKeywordHits(normalizedQuestion, prod.aliases),
    cHits: countKeywordHits(combinedText, prod.aliases)
  }))
    .filter((m) => m.cHits > 0)
    .sort((a, b) => (b.qHits !== a.qHits ? b.qHits - a.qHits : b.cHits - a.cHits))
    .slice(0, 2);

  let strongProductMatch = false;
  if (productMatches.length > 0) {
    if (productMatches[0].qHits > 0) {
      strongProductMatch = true;
    }
    for (const { prod } of productMatches) {
      matchedTopics.push(`CIBRC/FCO उत्पाद: ${prod.productName}`);
      blocks.push(`[सत्यापित CIBRC/FCO डेटा] ${formatVerifiedProductCompact(prod)}`);
    }
  }

  if (blocks.length === 0) {
    return {
      matched: false,
      matchStrength: 'none',
      matchedTopics: [],
      knowledgeBlock: SHAMGARH_UNIT_REFERENCE
    };
  }

  const isStrong = !options?.isFreshSearch && (strongCropMatch || strongCompatMatch || strongProductMatch);

  return {
    matched: true,
    matchStrength: isStrong ? 'strong' : 'partial',
    matchedTopics,
    knowledgeBlock: `${SHAMGARH_UNIT_REFERENCE}\n\n${blocks.join('\n\n')}`
  };
}
